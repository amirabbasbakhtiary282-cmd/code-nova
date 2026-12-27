// Integration tests for the admin user-management repository against the real
// (embedded PostgreSQL) database: list filters, pagination, transactional role
// and status changes, the last-active-admin rule under concurrency, audit rows,
// and the account-status checks used by login and every session read.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { authenticateCredentials, isActiveAccount } from "@/server/authz/credentials";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";

let repos: AppRepositories;
let seq = 0;

async function makeUser(name: string, email: string, roles: string[] = ["learner"], password?: string) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `${seq}-${email}`,
    passwordHash: password ? await hash(password, 4) : "not-a-real-hash",
  });
  const db = await getPgDb();
  for (const role of roles) {
    if (role === "learner") continue; // createUser already assigns the base role
    await db.insert(schema.userRoles).values({ userId: user.id, role }).onConflictDoNothing();
  }
  return user;
}

async function resetUsers() {
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
}

async function auditRows() {
  const db = await getPgDb();
  return db.select().from(schema.auditLogs);
}

beforeAll(async () => {
  repos = getRepositories();
  await resetUsers();
});

beforeEach(async () => {
  await resetUsers();
});

describe("listUsers: search, filters and pagination", () => {
  async function seed() {
    const zahra = await makeUser("Zahra Ahmadi", "zahra@example.test", ["learner", "mentor"]);
    const ali = await makeUser("Ali Karimi", "ali@example.test", ["learner"]);
    const sara = await makeUser("Sara Admin", "sara@example.test", ["learner", "admin"]);
    return { zahra, ali, sara };
  }

  const baseQuery = {
    sort: "newest" as const,
    search: "",
    role: null,
    joinedFrom: null,
    joinedTo: null,
    page: 1,
    pageSize: 20,
  };

  it("returns every user with roles, newest first, and the real total", async () => {
    const { zahra, ali, sara } = await seed();
    const result = await repos.adminUsers.listUsers(baseQuery);
    expect(result.total).toBe(3);
    expect(result.items.map((row) => row.id)).toEqual([sara.id, ali.id, zahra.id].sort((a, b) => b - a));
    const zahraRow = result.items.find((row) => row.id === zahra.id);
    expect(zahraRow?.roles).toEqual(["learner", "mentor"]);
    expect(zahraRow?.disabledAt).toBeNull();
  });

  it("sorts by name and email ascending, with id as the stable tiebreak", async () => {
    await seed();
    const byName = await repos.adminUsers.listUsers({ ...baseQuery, sort: "name" });
    expect(byName.items.map((row) => row.name)).toEqual(["Ali Karimi", "Sara Admin", "Zahra Ahmadi"]);
    const byEmail = await repos.adminUsers.listUsers({ ...baseQuery, sort: "email" });
    expect(byEmail.items.map((row) => row.email)).toEqual([...byEmail.items.map((row) => row.email)].sort());
  });

  it("sorts oldest first when asked", async () => {
    const { zahra, ali, sara } = await seed();
    const result = await repos.adminUsers.listUsers({ ...baseQuery, sort: "oldest" });
    expect(result.items.map((row) => row.id)).toEqual([zahra.id, ali.id, sara.id].sort((a, b) => a - b));
  });

  it("matches the name case-insensitively and the email by substring", async () => {
    await seed();
    const byName = await repos.adminUsers.listUsers({ ...baseQuery, search: "ahmadi" });
    expect(byName.items.map((row) => row.name)).toEqual(["Zahra Ahmadi"]);

    const byEmail = await repos.adminUsers.listUsers({ ...baseQuery, search: "ALI@example" });
    expect(byEmail.items.map((row) => row.name)).toEqual(["Ali Karimi"]);
  });

  it("matches a numeric search against the user id", async () => {
    const { ali } = await seed();
    const result = await repos.adminUsers.listUsers({ ...baseQuery, search: String(ali.id) });
    expect(result.items.some((row) => row.id === ali.id)).toBe(true);
  });

  it("treats LIKE wildcards literally", async () => {
    await seed();
    expect((await repos.adminUsers.listUsers({ ...baseQuery, search: "%" })).total).toBe(0);
    expect((await repos.adminUsers.listUsers({ ...baseQuery, search: "_" })).total).toBe(0);
  });

  it("treats SQL-injection text as a plain string and leaves the table intact", async () => {
    await seed();
    const result = await repos.adminUsers.listUsers({ ...baseQuery, search: "' OR '1'='1' --" });
    expect(result.total).toBe(0);
    expect((await repos.adminUsers.listUsers(baseQuery)).total).toBe(3);
  });

  it("filters by role", async () => {
    await seed();
    const mentors = await repos.adminUsers.listUsers({ ...baseQuery, role: "mentor" });
    expect(mentors.items.map((row) => row.name)).toEqual(["Zahra Ahmadi"]);
    const admins = await repos.adminUsers.listUsers({ ...baseQuery, role: "admin" });
    expect(admins.items.map((row) => row.name)).toEqual(["Sara Admin"]);
  });

  it("filters by membership date range (end bound exclusive)", async () => {
    await seed();
    const now = Date.now();
    const dayStart = new Date(now - 24 * 60 * 60 * 1000);
    const inRange = await repos.adminUsers.listUsers({
      ...baseQuery,
      joinedFrom: dayStart,
      joinedTo: new Date(now + 24 * 60 * 60 * 1000),
    });
    expect(inRange.total).toBe(3);
    const outOfRange = await repos.adminUsers.listUsers({
      ...baseQuery,
      joinedFrom: new Date("2000-01-01T00:00:00Z"),
      joinedTo: new Date("2000-01-02T00:00:00Z"),
    });
    expect(outOfRange.total).toBe(0);
  });

  it("paginates on the server with an accurate total", async () => {
    for (let index = 0; index < 25; index += 1) {
      await makeUser(`Learner ${index}`, `learner-${index}@example.test`);
    }
    const first = await repos.adminUsers.listUsers({ ...baseQuery, pageSize: 10, page: 1 });
    const last = await repos.adminUsers.listUsers({ ...baseQuery, pageSize: 10, page: 3 });
    const beyond = await repos.adminUsers.listUsers({ ...baseQuery, pageSize: 10, page: 9 });
    expect(first.total).toBe(25);
    expect(first.items).toHaveLength(10);
    expect(last.items).toHaveLength(5);
    expect(beyond.items).toHaveLength(0);
    const ids = new Set([...first.items, ...last.items].map((row) => row.id));
    expect(ids.size).toBe(15); // no overlap between pages
  });

  it("never returns password hashes or other columns beyond the admin row shape", async () => {
    await seed();
    const result = await repos.adminUsers.listUsers(baseQuery);
    for (const row of result.items) {
      expect(Object.keys(row).sort()).toEqual(["createdAt", "disabledAt", "email", "id", "name", "roles"]);
    }
  });
});

describe("grantOrRevokeRole", () => {
  it("grants a role, writes the audit row with actor and target, and reports a change", async () => {
    const admin = await makeUser("Admin One", "admin1@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test");

    const result = await repos.adminUsers.grantOrRevokeRole({
      actorId: admin.id,
      targetId: learner.id,
      role: "mentor",
      grant: true,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.changed).toBe(true);
    expect(result.user.roles).toEqual(["learner", "mentor"]);

    const audit = (await auditRows()).find((row) => row.action === "admin.user.role.grant");
    expect(audit?.userId).toBe(admin.id);
    expect(JSON.parse(audit?.meta ?? "{}")).toEqual({ targetUserId: learner.id, role: "mentor" });
  });

  it("is idempotent: a repeated grant changes nothing and writes no second audit row", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test");
    await repos.adminUsers.grantOrRevokeRole({ actorId: admin.id, targetId: learner.id, role: "mentor", grant: true });
    const again = await repos.adminUsers.grantOrRevokeRole({
      actorId: admin.id,
      targetId: learner.id,
      role: "mentor",
      grant: true,
    });
    expect(again.ok && again.changed).toBe(false);
    const grants = (await auditRows()).filter((row) => row.action === "admin.user.role.grant");
    expect(grants).toHaveLength(1);
  });

  it("returns not_found for a missing target without writing anything", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const result = await repos.adminUsers.grantOrRevokeRole({
      actorId: admin.id,
      targetId: 999_999,
      role: "mentor",
      grant: true,
    });
    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect((await auditRows()).filter((row) => row.action.startsWith("admin.user.role"))).toHaveLength(0);
  });

  it("refuses an admin revoking their own admin role and audits the denial", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const other = await makeUser("Other Admin", "other@example.test", ["admin"]);
    const result = await repos.adminUsers.grantOrRevokeRole({
      actorId: admin.id,
      targetId: admin.id,
      role: "admin",
      grant: false,
    });
    expect(result).toEqual({ ok: false, reason: "self_action" });

    const roles = await repos.adminUsers.getUser(admin.id);
    expect(roles?.roles).toContain("admin");
    expect(other.id).toBeGreaterThan(0);

    const denial = (await auditRows()).find((row) => row.action === "admin.user.denied");
    expect(denial?.userId).toBe(admin.id);
    expect(JSON.parse(denial?.meta ?? "{}")).toMatchObject({ reason: "self_action", operation: "role.revoke" });
  });

  it("stops the last active admin from being demoted by another admin", async () => {
    const first = await makeUser("Admin A", "a@example.test", ["admin"]);
    const second = await makeUser("Admin B", "b@example.test", ["admin"]);

    // A demotes B: two active admins exist, so this is allowed.
    const demoteB = await repos.adminUsers.grantOrRevokeRole({
      actorId: first.id,
      targetId: second.id,
      role: "admin",
      grant: false,
    });
    expect(demoteB.ok && demoteB.changed).toBe(true);

    // B (no longer an admin, but still holding a stale session) tries to demote A.
    // A is now the last active admin: refused.
    const demoteA = await repos.adminUsers.grantOrRevokeRole({
      actorId: second.id,
      targetId: first.id,
      role: "admin",
      grant: false,
    });
    expect(demoteA).toEqual({ ok: false, reason: "last_active_admin" });
    expect((await repos.adminUsers.getUser(first.id))?.roles).toContain("admin");
  });

  it("serializes concurrent mutual demotions: exactly one succeeds", async () => {
    const first = await makeUser("Admin A", "a@example.test", ["admin"]);
    const second = await makeUser("Admin B", "b@example.test", ["admin"]);

    const [x, y] = await Promise.all([
      repos.adminUsers.grantOrRevokeRole({ actorId: first.id, targetId: second.id, role: "admin", grant: false }),
      repos.adminUsers.grantOrRevokeRole({ actorId: second.id, targetId: first.id, role: "admin", grant: false }),
    ]);

    const outcomes = [x, y];
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.ok)).toEqual([{ ok: false, reason: "last_active_admin" }]);

    const db = await getPgDb();
    const remaining = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(schema.userRoles)
      .where(sql`${schema.userRoles.role} = 'admin'`);
    expect(remaining[0].value).toBe(1);
  });
});

describe("setDisabled and account status", () => {
  it("disables an account: the login is refused and the session check fails", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test", ["learner"], "correct-horse-battery");
    expect(await authenticateCredentials(learner.email, "correct-horse-battery")).not.toBeNull();
    expect(await isActiveAccount(learner.id)).toBe(true);

    const result = await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: true });
    expect(result.ok && result.changed).toBe(true);

    expect(await authenticateCredentials(learner.email, "correct-horse-battery")).toBeNull();
    expect(await isActiveAccount(learner.id)).toBe(false);
    expect((await repos.users.findById(learner.id))?.disabledAt).not.toBeNull();

    const audit = (await auditRows()).find((row) => row.action === "admin.user.status.disable");
    expect(audit?.userId).toBe(admin.id);
    expect(JSON.parse(audit?.meta ?? "{}")).toEqual({ targetUserId: learner.id });
  });

  it("re-enables an account and restores login", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test", ["learner"], "correct-horse-battery");
    await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: true });
    const result = await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: false });
    expect(result.ok && result.changed).toBe(true);
    expect(await authenticateCredentials(learner.email, "correct-horse-battery")).not.toBeNull();
    expect(await isActiveAccount(learner.id)).toBe(true);
  });

  it("disabling an already disabled account is a no-op with no audit row", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test");
    await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: true });
    const again = await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: true });
    expect(again.ok && again.changed).toBe(false);
    expect((await auditRows()).filter((row) => row.action === "admin.user.status.disable")).toHaveLength(1);
  });

  it("refuses to disable yourself", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    await makeUser("Other Admin", "other@example.test", ["admin"]);
    const result = await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: admin.id, disable: true });
    expect(result).toEqual({ ok: false, reason: "self_action" });
    expect(await isActiveAccount(admin.id)).toBe(true);
  });

  it("refuses to disable the last active admin (another admin acting)", async () => {
    const first = await makeUser("Admin A", "a@example.test", ["admin"]);
    const second = await makeUser("Admin B", "b@example.test", ["admin"]);
    const disableSecond = await repos.adminUsers.setDisabled({ actorId: first.id, targetId: second.id, disable: true });
    expect(disableSecond.ok && disableSecond.changed).toBe(true);

    // Only A remains active. B's stale actor tries to disable A.
    const disableFirst = await repos.adminUsers.setDisabled({ actorId: second.id, targetId: first.id, disable: true });
    expect(disableFirst).toEqual({ ok: false, reason: "last_active_admin" });
    expect(await isActiveAccount(first.id)).toBe(true);
  });

  it("returns not_found for a missing account", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    expect(await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: 999_999, disable: true })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("isActiveAccount is false for invalid or unknown ids", async () => {
    expect(await isActiveAccount(0)).toBe(false);
    expect(await isActiveAccount(-5)).toBe(false);
    expect(await isActiveAccount(999_999)).toBe(false);
  });
});

describe("audit trail hygiene", () => {
  it("never stores emails, names or password material in audit meta", async () => {
    const admin = await makeUser("Admin", "admin@example.test", ["admin"]);
    const learner = await makeUser("Learner", "learner@example.test");
    await repos.adminUsers.grantOrRevokeRole({ actorId: admin.id, targetId: learner.id, role: "mentor", grant: true });
    await repos.adminUsers.setDisabled({ actorId: admin.id, targetId: learner.id, disable: true });

    const rows = (await auditRows()).filter((row) => row.action.startsWith("admin.user."));
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      expect(row.meta ?? "").not.toMatch(/@|password|hash/i);
    }
  });
});
