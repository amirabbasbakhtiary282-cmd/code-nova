// Account lifecycle (enable/disable) tests: policy, repository rules under
// concurrency, login/session enforcement, the admin Server Action and REST API,
// the status filter, and audit hygiene.
//
// Session cookie/JWT verification is Auth.js's job (mocked here, like the
// other admin suites); everything after it is the real code path: the
// account lookup, the pure policy, the service layer and the repository.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import {
  evaluateAccountStatus,
  type AccountStatusInput,
} from "@/server/authz/user-management";
import {
  ForbiddenError,
  UnauthenticatedError,
  getAdminAccess,
  requireAdminAccess,
} from "@/server/authz/session";
import { getActiveAccount, activeAccountId } from "@/server/authz/account";
import { authenticateCredentials } from "@/server/authz/credentials";
import {
  AdminInputError,
  changeAccountStatus,
  listAdminUsers,
  parseAdminUserListQuery,
} from "@/server/services/admin-users";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { GET as progressSnapshotGET } from "@/app/api/progress/route";
import { GET as adminUsersGET } from "@/app/api/admin/users/route";
import { GET as adminOverviewGET } from "@/app/api/admin/overview/route";
import { changeAccountStatusAction } from "@/app/admin/(panel)/users/actions";
import type { AdminUserActionState } from "@/components/admin/users/action-state";

const { authMock, revalidatePathMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

const PASSWORD = "correct-horse-battery";
let repos: AppRepositories;
let seq = 0;

async function makeUser(name: string, roles: string[] = []) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `account-${seq}-${Date.now()}@example.test`,
    passwordHash: await hash(PASSWORD, 4),
  });
  const db = await getPgDb();
  for (const role of roles) {
    if (role === "learner") continue; // createUser already assigns the base role
    await db.insert(schema.userRoles).values({ userId: user.id, role }).onConflictDoNothing();
  }
  return user;
}

function sessionFor(userId: number) {
  return { user: { id: String(userId), name: "x", email: "x@example.test" } };
}
function signInAs(userId: number) {
  authMock.mockResolvedValue(sessionFor(userId));
}
function signOut() {
  authMock.mockResolvedValue(null);
}
function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}
function adminActor(userId: number, name = "مدیر", email = "admin@example.test"): AuthorizedAdmin {
  return { status: "authorized", userId, name, email, roles: ["learner", "admin"] };
}
const IDLE: AdminUserActionState = { status: "idle", message: "" };

beforeAll(() => {
  repos = getRepositories();
});
beforeEach(async () => {
  authMock.mockReset();
  revalidatePathMock.mockReset();
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
});

describe("policy: evaluateAccountStatus (pure)", () => {
  const base: AccountStatusInput = {
    actorId: 1,
    targetId: 2,
    targetRoles: ["learner"],
    targetDisabledAt: null,
    enabledAdminCount: 2,
    disabled: true,
  };

  it("allows disabling another enabled admin while another enabled admin remains", () => {
    expect(evaluateAccountStatus({ ...base, targetId: 3, targetRoles: ["admin"], enabledAdminCount: 2 }))
      .toEqual({ allowed: true, changed: true });
  });

  it("refuses to disable the last enabled administrator", () => {
    expect(evaluateAccountStatus({ ...base, targetRoles: ["admin"], enabledAdminCount: 1 }))
      .toEqual({ allowed: false, reason: "last_active_admin" });
  });

  it("refuses self-disable even for a non-admin actor targeting themselves", () => {
    expect(evaluateAccountStatus({ ...base, targetId: base.actorId }))
      .toEqual({ allowed: false, reason: "self_action" });
  });

  it("treats re-disabling an already-disabled account as a no-op (no lockout rules)", () => {
    expect(evaluateAccountStatus({ ...base, targetId: base.actorId, targetDisabledAt: new Date(), enabledAdminCount: 1, targetRoles: ["admin"] }))
      .toEqual({ allowed: true, changed: false });
  });

  it("enabling is always allowed and reports changed only when the state flips", () => {
    expect(evaluateAccountStatus({ ...base, disabled: false, targetDisabledAt: new Date() }))
      .toEqual({ allowed: true, changed: true });
    expect(evaluateAccountStatus({ ...base, disabled: false, targetDisabledAt: null }))
      .toEqual({ allowed: true, changed: false });
  });
});

describe("migration: existing accounts stay enabled", () => {
  it("pre-existing rows (and new inserts) have disabled_at NULL by default", async () => {
    const db = await getPgDb();
    await db.execute(
      sql`insert into users (name, email, password_hash) values ('قدیمی', 'legacy@example.test', 'hash')`,
    );
    const rows = await db.execute(
      sql`select disabled_at is null as enabled from users where email = 'legacy@example.test'`,
    );
    const list = (Array.isArray(rows) ? rows : (rows as unknown as { rows: unknown[] }).rows) as { enabled: boolean }[];
    expect(list[0]?.enabled).toBe(true);
  });
});

describe("repository: setAccountDisabled", () => {
  it("disables and re-enables an account, writing audited transitions", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const target = await makeUser("زبان‌آموز");

    const disable = await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: target.id, disabled: true });
    expect(disable).toMatchObject({ ok: true, changed: true });
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeInstanceOf(Date);

    const enable = await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: target.id, disabled: false });
    expect(enable).toMatchObject({ ok: true, changed: true });
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeNull();

    const db = await getPgDb();
    const actions = (await db.select().from(schema.auditLogs)).map((row) => row.action);
    expect(actions).toContain("admin.user.account.disable");
    expect(actions).toContain("admin.user.account.enable");
  });

  it("no-op transitions write no audit row", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const target = await makeUser("زبان‌آموز");
    await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: target.id, disabled: true });
    const noop = await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: target.id, disabled: true });
    expect(noop).toMatchObject({ ok: true, changed: false });

    const db = await getPgDb();
    const disables = (await db.select().from(schema.auditLogs)).filter((row) => row.action === "admin.user.account.disable");
    expect(disables).toHaveLength(1);
  });

  it("refuses self-disable and audits the refusal", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const outcome = await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: admin.id, disabled: true });
    expect(outcome).toEqual({ ok: false, reason: "self_action" });

    const db = await getPgDb();
    const denied = (await db.select().from(schema.auditLogs)).find((row) => row.action === "admin.user.denied");
    expect(denied?.userId).toBe(admin.id);
    expect(JSON.parse(denied?.meta ?? "{}")).toMatchObject({ operation: "account.disable", reason: "self_action", targetUserId: admin.id });
    expect((await repos.adminUsers.getUser(admin.id))?.disabledAt).toBeNull();
  });

  it("refuses to disable the last enabled administrator (defense in depth)", async () => {
    const admin = await makeUser("تنها مدیر", ["admin"]);
    const learner = await makeUser("کاریابی خارج از مسیر");
    const outcome = await repos.adminUsers.setAccountDisabled({ actorId: learner.id, targetId: admin.id, disabled: true });
    expect(outcome).toEqual({ ok: false, reason: "last_active_admin" });
    expect((await repos.adminUsers.getUser(admin.id))?.disabledAt).toBeNull();
  });

  it("a disabled administrator no longer counts as an enabled admin for the floor rule", async () => {
    const first = await makeUser("مدیر A", ["admin"]);
    const second = await makeUser("مدیر B", ["admin"]);
    await repos.adminUsers.setAccountDisabled({ actorId: first.id, targetId: second.id, disabled: true });
    expect((await repos.adminUsers.getUser(second.id))?.disabledAt).toBeInstanceOf(Date);
    // Only one enabled admin remains; nobody can disable them.
    const outcome = await repos.adminUsers.setAccountDisabled({ actorId: second.id, targetId: first.id, disabled: true });
    expect(outcome).toEqual({ ok: false, reason: "last_active_admin" });
  });

  it("serializes concurrent mutual disables: exactly one succeeds", async () => {
    const first = await makeUser("مدیر A", ["admin"]);
    const second = await makeUser("مدیر B", ["admin"]);
    const outcomes = await Promise.all([
      repos.adminUsers.setAccountDisabled({ actorId: first.id, targetId: second.id, disabled: true }),
      repos.adminUsers.setAccountDisabled({ actorId: second.id, targetId: first.id, disabled: true }),
    ]);
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.ok)).toEqual([{ ok: false, reason: "last_active_admin" }]);

    const db = await getPgDb();
    const disabledCount = (await db
      .select({ value: sql<number>`count(*)::int` })
      .from(schema.users)
      .where(sql`${schema.users.disabledAt} is not null`))[0].value;
    expect(disabledCount).toBe(1);
  });

  it("never stores emails, names or password material in audit meta", async () => {
    const admin = await makeUser("مدیر یگانه", ["admin"]);
    const target = await makeUser("علی کریمی", []);
    await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: target.id, disabled: true });

    const db = await getPgDb();
    for (const row of await db.select().from(schema.auditLogs)) {
      expect(row.meta).not.toContain(target.email);
      expect(row.meta).not.toContain(target.name);
      expect(row.meta).not.toContain("password");
    }
    const disableRow = (await db.select().from(schema.auditLogs)).find((row) => row.action === "admin.user.account.disable");
    expect(Object.keys(JSON.parse(disableRow?.meta ?? "{}")).sort()).toEqual(["disabled", "targetUserId"]);
  });
});

describe("login and session enforcement", () => {
  it("a disabled account cannot authenticate, and re-enabling restores access", async () => {
    const user = await makeUser("کاربر عادی");
    expect(await authenticateCredentials(user.email, PASSWORD)).toMatchObject({ id: user.id });

    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${user.id}`);

    expect(await authenticateCredentials(user.email, PASSWORD)).toBeNull();

    await db.execute(sql`update users set disabled_at = null where id = ${user.id}`);
    expect(await authenticateCredentials(user.email, PASSWORD)).toMatchObject({ id: user.id });
  });

  it("disabled and wrong-password failures are indistinguishable (both null)", async () => {
    const user = await makeUser("کاربر عادی");
    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${user.id}`);
    expect(await authenticateCredentials(user.email, PASSWORD)).toBeNull();
    expect(await authenticateCredentials(user.email, "wrong-password-value")).toBeNull();
    expect(await authenticateCredentials("nobody@example.test", PASSWORD)).toBeNull();
  });

  it("getActiveAccount reports the flip on the very next request (no token surgery)", async () => {
    const user = await makeUser("کاربر عادی");
    signInAs(user.id);
    expect((await getActiveAccount()).status).toBe("active");

    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${user.id}`);
    expect(await getActiveAccount()).toEqual({ status: "disabled", userId: user.id });
    expect(await activeAccountId()).toBeNull();

    await db.execute(sql`update users set disabled_at = null where id = ${user.id}`);
    expect((await getActiveAccount()).status).toBe("active");
  });

  it("disabled administrators are denied admin access — and so are disabled learners", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const learner = await makeUser("زبان‌آموز");
    const db = await getPgDb();

    signInAs(admin.id);
    expect((await getAdminAccess()).status).toBe("authorized");
    await db.execute(sql`update users set disabled_at = now() where id = ${admin.id}`);
    const denied = await getAdminAccess();
    expect(denied).toMatchObject({ status: "forbidden", userId: admin.id });
    await expect(requireAdminAccess()).rejects.toBeInstanceOf(ForbiddenError);

    signInAs(learner.id);
    await db.execute(sql`update users set disabled_at = now() where id = ${learner.id}`);
    expect((await getAdminAccess()).status).toBe("forbidden");
    await expect(requireAdminAccess()).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("guests and sessions of deleted accounts get the unauthenticated outcome", async () => {
    signOut();
    expect(await getActiveAccount()).toEqual({ status: "unauthenticated" });
    signInAs(999_999_999);
    expect(await getActiveAccount()).toEqual({ status: "unauthenticated" });
    expect((await getAdminAccess()).status).toBe("unauthenticated");
    await expect(requireAdminAccess()).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});

describe("status filter: parse and repository", () => {
  it("parses the allowlist, defaults to all, rejects unknown values", () => {
    expect(parseAdminUserListQuery({}).status).toBe("all");
    expect(parseAdminUserListQuery({ status: "enabled" }).status).toBe("enabled");
    expect(parseAdminUserListQuery({ status: "disabled" }).status).toBe("disabled");
    expect(() => parseAdminUserListQuery({ status: "banned" })).toThrow(AdminInputError);
    expect(() => parseAdminUserListQuery({ status: "all; DROP TABLE users" })).toThrow(AdminInputError);
  });

  it("filters the list by account status and composes with role filtering", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const learnerA = await makeUser("کاربر الف");
    const learnerB = await makeUser("کاربر ب");
    await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: learnerB.id, disabled: true });

    const all = await repos.adminUsers.listUsers({ sort: "newest", search: "", role: null, joinedFrom: null, joinedTo: null, status: "all", page: 1, pageSize: 20 });
    expect(all.total).toBe(3);

    const enabled = await repos.adminUsers.listUsers({ sort: "newest", search: "", role: null, joinedFrom: null, joinedTo: null, status: "enabled", page: 1, pageSize: 20 });
    expect(enabled.items.map((row) => row.id).sort()).toEqual([admin.id, learnerA.id].sort());

    const disabled = await repos.adminUsers.listUsers({ sort: "newest", search: "", role: null, joinedFrom: null, joinedTo: null, status: "disabled", page: 1, pageSize: 20 });
    expect(disabled.items.map((row) => row.id)).toEqual([learnerB.id]);

    const disabledAdmins = await repos.adminUsers.listUsers({ sort: "newest", search: "", role: "admin", joinedFrom: null, joinedTo: null, status: "disabled", page: 1, pageSize: 20 });
    expect(disabledAdmins.total).toBe(0);

    const page = await listAdminUsers(adminActor(admin.id), { status: "disabled" });
    expect(page.items.map((row) => row.id)).toEqual([learnerB.id]);
  });
});

describe("API route handlers", () => {
  it("/api/progress requires an active account; guests get 401, disabled get 403", async () => {
    const learner = await makeUser("کاربر عادی");

    signOut();
    const guestResponse = await progressSnapshotGET();
    expect(guestResponse.status).toBe(401);

    signInAs(learner.id);
    const activeResponse = await progressSnapshotGET();
    expect(activeResponse.status).toBe(200);

    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${learner.id}`);
    const disabledResponse = await progressSnapshotGET();
    expect(disabledResponse.status).toBe(403);
    expect((await disabledResponse.json()).error).toBe("account_disabled");
  });

  it("/api/admin/users: status filter returns only matching accounts; unknown values are 400", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const disabledTarget = await makeUser("کاربر غیرفعال");
    await repos.adminUsers.setAccountDisabled({ actorId: admin.id, targetId: disabledTarget.id, disabled: true });

    signInAs(admin.id);
    const all = await adminUsersGET(new Request("http://localhost/api/admin/users"));
    expect(all.status).toBe(200);
    expect((await all.json()).total).toBe(2);

    const onlyDisabled = await adminUsersGET(new Request("http://localhost/api/admin/users?status=disabled"));
    const disabledBody = await onlyDisabled.json();
    expect(onlyDisabled.status).toBe(200);
    expect((disabledBody.items as Array<{ email: string }>).map((row) => row.email)).toEqual([disabledTarget.email]);

    const bogus = await adminUsersGET(new Request("http://localhost/api/admin/users?status=banned"));
    expect(bogus.status).toBe(400);
  });

  it("/api/admin/users: enabled admin gets 200, disabled admin gets 403, guest 401", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const request = new Request("http://localhost/api/admin/users");

    signOut();
    expect((await adminUsersGET(request)).status).toBe(401);

    signInAs(admin.id);
    expect((await adminUsersGET(request)).status).toBe(200);

    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${admin.id}`);
    const response = await adminUsersGET(request);
    expect(response.status).toBe(403);

    expect((await adminOverviewGET()).status).toBe(403);
  });
});

describe("Server Action: changeAccountStatusAction", () => {
  it("guest is refused before any write", async () => {
    const target = await makeUser("هدف");
    signOut();
    const result = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "disable", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(result.message).toContain("نشست شما معتبر نیست");
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeNull();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("a learner forging a disable request is refused and it is audited", async () => {
    const learner = await makeUser("زبان‌آموز");
    const target = await makeUser("هدف");
    signInAs(learner.id);
    const result = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "disable", confirm: "yes" }),
    );
    expect(result).toEqual({ status: "error", message: "دسترسی مدیریت ندارید." });
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeNull();

    const db = await getPgDb();
    const denied = (await db.select().from(schema.auditLogs)).find((row) => row.action === "admin.access.denied");
    expect(denied?.userId).toBe(learner.id);
    expect(JSON.parse(denied?.meta ?? "{}")).toEqual({ operation: "user.account" });
  });

  it("a disabled administrator is refused too", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const target = await makeUser("هدف");
    signInAs(admin.id);
    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${admin.id}`);
    const result = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "disable", confirm: "yes" }),
    );
    expect(result).toEqual({ status: "error", message: "دسترسی مدیریت ندارید." });
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeNull();
  });

  it("missing confirmation is refused without touching the account", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const target = await makeUser("هدف");
    signInAs(admin.id);
    const result = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "disable" }),
    );
    expect(result).toEqual({ status: "error", message: "عملیات تأیید نشده است." });
    expect((await repos.adminUsers.getUser(target.id))?.disabledAt).toBeNull();
  });

  it("an admin can disable and re-enable a learner; the disabled learner loses API access in between", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    const target = await makeUser("زبان‌آموز");

    signInAs(admin.id);
    const disabled = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "disable", confirm: "yes" }),
    );
    expect(disabled).toMatchObject({ status: "success" });
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/users");

    signInAs(target.id);
    expect((await progressSnapshotGET()).status).toBe(403);
    expect(await authenticateCredentials(target.email, PASSWORD)).toBeNull();

    signInAs(admin.id);
    const enabled = await changeAccountStatusAction(
      IDLE,
      form({ userId: String(target.id), operation: "enable", confirm: "yes" }),
    );
    expect(enabled).toMatchObject({ status: "success" });

    signInAs(target.id);
    expect((await progressSnapshotGET()).status).toBe(200);
  });

  it("service-level denial maps to the same Persian message", async () => {
    const admin = await makeUser("مدیر", ["admin"]);
    signInAs(admin.id);
    const outcome = await changeAccountStatus(adminActor(admin.id), { targetId: String(admin.id), disabled: true });
    expect(outcome.ok).toBe(false);
    expect(outcome.ok === false && outcome.message).toContain("حساب خودتان");
  });
});
