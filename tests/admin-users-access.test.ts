// Access-control tests for admin user management: guest, normal user and admin
// calling the Server Actions and the REST list API directly, with forged input.
//
// Only the Auth.js session read is mocked (cookie/JWT verification is Auth.js's
// job). Everything after it is the real code path: the role lookup in the
// database, the central policy, the service validation and the repository.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { isActiveAccount } from "@/server/authz/credentials";
import { GET } from "@/app/api/admin/users/route";
import { changeUserRoleAction, changeUserStatusAction } from "@/app/admin/(panel)/users/actions";
import type { AdminUserActionState } from "@/components/admin/users/action-state";

const { authMock, revalidatePathMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));

let repos: AppRepositories;
let seq = 0;

async function makeUser(name: string, roles: string[] = []) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `access-${seq}-${Date.now()}@example.test`,
    passwordHash: await hash("correct-horse-battery", 4),
  });
  const db = await getPgDb();
  for (const role of roles) {
    await db.insert(schema.userRoles).values({ userId: user.id, role }).onConflictDoNothing();
  }
  return user;
}

function signInAs(userId: number) {
  authMock.mockResolvedValue({ user: { id: String(userId), name: "x", email: "x@example.test" } });
}

function signOut() {
  authMock.mockResolvedValue(null);
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const IDLE: AdminUserActionState = { status: "idle", message: "" };

async function rolesOf(userId: number): Promise<string[]> {
  return repos.roles.listRolesForUser(userId);
}

async function auditCount(action: string): Promise<number> {
  const db = await getPgDb();
  const rows = await db.select().from(schema.auditLogs).where(sql`${schema.auditLogs.action} = ${action}`);
  return rows.length;
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  authMock.mockReset();
  revalidatePathMock.mockReset();
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
});

describe("Server Action: change user role", () => {
  it("guest: refused before any write, with a session-expired message", async () => {
    signOut();
    const target = await makeUser("Target");
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "grant", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(result.message).toContain("نشست شما معتبر نیست");
    expect(await rolesOf(target.id)).toEqual(["learner"]);
    expect(await auditCount("admin.user.role.grant")).toBe(0);
  });

  it("normal user: forged request to grant admin to self is refused and changes nothing", async () => {
    const learner = await makeUser("Learner");
    signInAs(learner.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(learner.id), role: "admin", operation: "grant", confirm: "yes" }),
    );
    expect(result).toEqual({ status: "error", message: "دسترسی مدیریت ندارید." });
    expect(await rolesOf(learner.id)).toEqual(["learner"]);
    expect(revalidatePathMock).not.toHaveBeenCalled();

    // The refused attempt is attributed to the signed-in user in the audit trail.
    const db = await getPgDb();
    const denied = await db
      .select()
      .from(schema.auditLogs)
      .where(sql`${schema.auditLogs.action} = 'admin.access.denied'`);
    expect(denied.some((row) => row.userId === learner.id && row.meta === JSON.stringify({ operation: "user.role" }))).toBe(true);
  });

  it("normal user: forged request on another account is refused", async () => {
    const learner = await makeUser("Learner");
    const target = await makeUser("Target");
    signInAs(learner.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "grant", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(await rolesOf(target.id)).toEqual(["learner"]);
  });

  it("a session that only claims admin in the form, but holds no DB role, is refused", async () => {
    const learner = await makeUser("Learner");
    const target = await makeUser("Target");
    signInAs(learner.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "grant", confirm: "yes", roles: "admin", isAdmin: "true" }),
    );
    expect(result.message).toBe("دسترسی مدیریت ندارید.");
    expect(await rolesOf(target.id)).toEqual(["learner"]);
  });

  it("admin: grants mentor, audits it, and refreshes the affected pages", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "grant", confirm: "yes" }),
    );
    expect(result).toEqual({ status: "success", message: "نقش مربی به کاربر داده شد." });
    expect(await rolesOf(target.id)).toEqual(["learner", "mentor"]);
    expect(await auditCount("admin.user.role.grant")).toBe(1);
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/users");
  });

  it("admin: an unconfirmed request is refused", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "grant" }),
    );
    expect(result).toEqual({ status: "error", message: "عملیات تأیید نشده است." });
    expect(await rolesOf(target.id)).toEqual(["learner"]);
  });

  it("admin: reserved future roles cannot be granted, even by a crafted request", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    for (const role of ["super_admin", "content_manager", "instructor", "moderator", "analyst", "learner"]) {
      const result = await changeUserRoleAction(
        IDLE,
        form({ userId: String(target.id), role, operation: "grant", confirm: "yes" }),
      );
      expect(result.status).toBe("error");
      expect(result.message).toBe("این نقش از پنل قابل تغییر نیست.");
    }
    expect(await rolesOf(target.id)).toEqual(["learner"]);
  });

  it("admin: an operation outside the allowlist is refused", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(target.id), role: "mentor", operation: "delete", confirm: "yes" }),
    );
    expect(result).toEqual({ status: "error", message: "عملیات نامعتبر است." });
  });

  it("admin: injection-shaped or non-numeric ids are rejected before the database", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    signInAs(admin.id);
    for (const userId of ["1 OR 1=1", "-1", "0", "1.5", "abc", ""]) {
      const result = await changeUserRoleAction(
        IDLE,
        form({ userId, role: "mentor", operation: "grant", confirm: "yes" }),
      );
      expect(result).toEqual({ status: "error", message: "شناسه کاربر معتبر نیست." });
    }
  });

  it("admin: mass-assignment fields are ignored; only role, operation and userId count", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({
        userId: String(target.id),
        role: "mentor",
        operation: "grant",
        confirm: "yes",
        actorId: String(target.id),
        disabledAt: "2000-01-01",
        roles: "admin",
      }),
    );
    expect(result.status).toBe("success");
    expect(await rolesOf(target.id)).toEqual(["learner", "mentor"]);
    const audit = await (await getPgDb()).select().from(schema.auditLogs);
    expect(audit.find((row) => row.action === "admin.user.role.grant")?.userId).toBe(admin.id);
  });

  it("admin: cannot revoke their own admin role", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    await makeUser("Second Admin", ["admin"]);
    signInAs(admin.id);
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(admin.id), role: "admin", operation: "revoke", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(result.message).toContain("قفل‌شدن حساب");
    expect(await rolesOf(admin.id)).toContain("admin");
  });

  it("admin: a demoted admin's still-open session is refused by the guard on the next request", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const other = await makeUser("Other Admin", ["admin"]);
    signInAs(other.id);
    const demoted = await changeUserRoleAction(
      IDLE,
      form({ userId: String(admin.id), role: "admin", operation: "revoke", confirm: "yes" }),
    );
    expect(demoted.status).toBe("success");

    // `admin` still has a valid cookie, but the role is read from the database
    // on every request, so the action is refused before anything is written.
    signInAs(admin.id);
    const stale = await changeUserRoleAction(
      IDLE,
      form({ userId: String(other.id), role: "admin", operation: "revoke", confirm: "yes" }),
    );
    expect(stale).toEqual({ status: "error", message: "دسترسی مدیریت ندارید." });
    expect(await rolesOf(other.id)).toContain("admin");
  });

  it("admin: the last active admin cannot revoke their own admin role even with another admin present but disabled", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const other = await makeUser("Other Admin", ["admin"]);
    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${other.id}`);
    signInAs(admin.id);
    // `other` is disabled, so `admin` is the only active admin: self-revocation is refused.
    const result = await changeUserRoleAction(
      IDLE,
      form({ userId: String(admin.id), role: "admin", operation: "revoke", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(await rolesOf(admin.id)).toContain("admin");
  });

  it("does not leak database internals: unexpected failures get a generic message", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const spy = vi
      .spyOn(repos.adminUsers, "grantOrRevokeRole")
      .mockRejectedValueOnce(new Error('connection string postgres://user:SECRET@db.internal/x failed'));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await changeUserRoleAction(
        IDLE,
        form({ userId: String(target.id), role: "mentor", operation: "grant", confirm: "yes" }),
      );
      expect(result.status).toBe("error");
      expect(result.message).not.toMatch(/SECRET|postgres|db\.internal|connection/i);
      expect(consoleSpy.mock.calls.flat().join(" ")).not.toMatch(/SECRET/);
    } finally {
      spy.mockRestore();
      consoleSpy.mockRestore();
    }
  });
});

describe("Server Action: change account status", () => {
  it("guest: refused before any write", async () => {
    signOut();
    const target = await makeUser("Target");
    const result = await changeUserStatusAction(IDLE, form({ userId: String(target.id), operation: "disable", confirm: "yes" }));
    expect(result.status).toBe("error");
    expect(await isActiveAccount(target.id)).toBe(true);
  });

  it("normal user: cannot disable anyone (forged request)", async () => {
    const learner = await makeUser("Learner");
    const target = await makeUser("Target");
    signInAs(learner.id);
    const result = await changeUserStatusAction(IDLE, form({ userId: String(target.id), operation: "disable", confirm: "yes" }));
    expect(result).toEqual({ status: "error", message: "دسترسی مدیریت ندارید." });
    expect(await isActiveAccount(target.id)).toBe(true);
    expect(await auditCount("admin.user.status.disable")).toBe(0);
  });

  it("admin: disables an account (audited) and the account stops being active", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    const result = await changeUserStatusAction(IDLE, form({ userId: String(target.id), operation: "disable", confirm: "yes" }));
    expect(result.status).toBe("success");
    expect(result.message).toContain("نشست‌های فعلی او دیگر معتبر نیستند");
    expect(await isActiveAccount(target.id)).toBe(false);
    expect(await auditCount("admin.user.status.disable")).toBe(1);
  });

  it("admin: cannot disable themselves", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    await makeUser("Second Admin", ["admin"]);
    signInAs(admin.id);
    const result = await changeUserStatusAction(IDLE, form({ userId: String(admin.id), operation: "disable", confirm: "yes" }));
    expect(result.status).toBe("error");
    expect(await isActiveAccount(admin.id)).toBe(true);
  });

  it("admin: unconfirmed and unknown-operation requests are refused", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    const target = await makeUser("Target");
    signInAs(admin.id);
    expect((await changeUserStatusAction(IDLE, form({ userId: String(target.id), operation: "disable" }))).message).toBe(
      "عملیات تأیید نشده است.",
    );
    expect((await changeUserStatusAction(IDLE, form({ userId: String(target.id), operation: "ban", confirm: "yes" }))).message).toBe(
      "عملیات نامعتبر است.",
    );
    expect(await isActiveAccount(target.id)).toBe(true);
  });
});

describe("REST: GET /api/admin/users (direct API access)", () => {
  function get(query = "") {
    return GET(new Request(`http://localhost/api/admin/users${query}`));
  }

  it("guest: 401 JSON, no-store, no data", async () => {
    signOut();
    const response = await get();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: "unauthenticated" });
    expect(body.items).toBeUndefined();
  });

  it("normal user: 403 JSON with no user data", async () => {
    const learner = await makeUser("Learner");
    await makeUser("Someone Else");
    signInAs(learner.id);
    const response = await get();
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: "forbidden" });
    expect(body.items).toBeUndefined();
  });

  it("admin: 200 with a real page of users and no password hashes", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    await makeUser("Learner A");
    signInAs(admin.id);
    const response = await get("?page=1");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.total).toBe(2);
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
  });

  it("admin: unknown role filter is 400, never widened to all users", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    signInAs(admin.id);
    const response = await get("?role=super_admin");
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_query");
  });

  it("admin: malformed dates and page numbers are 400", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    signInAs(admin.id);
    expect((await get("?from=2026-02-31")).status).toBe(400);
    expect((await get("?page=abc")).status).toBe(400);
  });

  it("admin: an unknown sort order is 400, not silently ignored", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    signInAs(admin.id);
    const response = await get("?sort=email%20DESC%3B%20DROP");
    expect(response.status).toBe(400);
  });

  it("admin: SQL-injection search returns an empty page, not a database error", async () => {
    const admin = await makeUser("Admin", ["admin"]);
    await makeUser("Learner A");
    signInAs(admin.id);
    const response = await get(`?q=${encodeURIComponent("' OR 1=1 --")}`);
    expect(response.status).toBe(200);
    expect((await response.json()).total).toBe(0);
  });
});
