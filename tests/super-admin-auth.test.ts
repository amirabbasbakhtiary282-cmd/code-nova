// Dedicated Super Admin: env provisioning, username-or-email login, forced
// first-login password change, and the server-side «پنل مدیریت» visibility
// decision. Runs against the real schema (embedded PostgreSQL, migrations
// applied); only the Auth.js session cookie is mocked (same pattern as
// tests/admin-access.test.ts), everything after it is the real code path.
import { compare } from "bcryptjs";
import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { authenticateCredentials } from "@/server/authz/credentials";
import { canSeeAdminPanel, getAdminAccess } from "@/server/authz/session";
import { provisionSuperAdminFromEnv, ProvisionError } from "@/server/services/admin-provision";
import { changePassword, PasswordChangeError } from "@/server/services/auth-service";
import { hash } from "bcryptjs";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("@/auth", () => ({ auth: authMock }));

const ENV = {
  ADMIN_USERNAME: "SuperAdmin",
  ADMIN_EMAIL: "Boss@Example.Test",
  ADMIN_INITIAL_PASSWORD: "initial-secret-password-1",
};
const USERNAME = "superadmin";
const EMAIL = "boss@example.test";
const INITIAL = ENV.ADMIN_INITIAL_PASSWORD;
const NEW_PASSWORD = "changed-secret-password-2";

let repos: AppRepositories;

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
  authMock.mockReset();
});

afterEach(() => {
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_INITIAL_PASSWORD;
});

function sessionFor(userId: number) {
  return { user: { id: userId, name: "مدیر سیستم", email: EMAIL } };
}

describe("provisionSuperAdminFromEnv", () => {
  it("creates the Super Admin with bcrypt hash, super_admin role and forced-change flag", async () => {
    const result = await provisionSuperAdminFromEnv({ ...ENV });
    expect(result).toEqual({
      status: "created",
      userId: expect.any(Number),
      username: USERNAME,
      email: EMAIL,
      mustChangePassword: true,
    });

    const user = await repos.users.findByEmail(EMAIL);
    expect(user).not.toBeNull();
    expect(user?.username).toBe(USERNAME);
    expect(user?.mustChangePassword).toBe(true);
    expect(user?.passwordHash).not.toBe(INITIAL);
    expect(await compare(INITIAL, user?.passwordHash ?? "")).toBe(true);
    expect(await repos.roles.listRolesForUser(user?.id ?? -1)).toContain("super_admin");
  });

  it("refuses to promote an existing ordinary account that owns the admin email", async () => {
    const normal = await repos.users.createUser({
      name: "کاربر عادی",
      email: EMAIL,
      passwordHash: await hash("ordinary-user-password", 4),
    });
    await expect(provisionSuperAdminFromEnv({ ...ENV })).rejects.toBeInstanceOf(ProvisionError);
    const roles = await repos.roles.listRolesForUser(normal.id);
    expect(roles).not.toContain("super_admin");
  });

  it("is idempotent and never resets a password that was already changed", async () => {
    const first = await provisionSuperAdminFromEnv({ ...ENV });
    await changePassword(first.userId, INITIAL, NEW_PASSWORD);

    const second = await provisionSuperAdminFromEnv({ ...ENV });
    expect(second.status).toBe("existing");
    expect(second.mustChangePassword).toBe(false);
    expect(await authenticateCredentials(USERNAME, NEW_PASSWORD)).not.toBeNull();
    expect(await authenticateCredentials(USERNAME, INITIAL)).toBeNull();
  });

  it("while the forced change is pending, a re-run resets to the env password and keeps the flag", async () => {
    const first = await provisionSuperAdminFromEnv({ ...ENV });
    const second = await provisionSuperAdminFromEnv({
      ...ENV,
      ADMIN_INITIAL_PASSWORD: "rotated-initial-password",
    });
    expect(second.userId).toBe(first.userId);
    expect(second.mustChangePassword).toBe(true);
    expect(await authenticateCredentials(USERNAME, "rotated-initial-password")).not.toBeNull();
    expect(await authenticateCredentials(USERNAME, INITIAL)).toBeNull();
  });
});

describe("login by username or email", () => {
  it("accepts the admin username (any casing) and the admin email, rejects wrong passwords", async () => {
    await provisionSuperAdminFromEnv({ ...ENV });

    const byUsername = await authenticateCredentials(USERNAME, INITIAL);
    expect(byUsername?.email).toBe(EMAIL);
    expect(byUsername?.mustChangePassword).toBe(true);

    const byUpperUsername = await authenticateCredentials("SUPERADMIN", INITIAL);
    expect(byUpperUsername?.id).toBe(byUsername?.id);

    const byEmail = await authenticateCredentials(EMAIL, INITIAL);
    expect(byEmail?.id).toBe(byUsername?.id);

    expect(await authenticateCredentials(USERNAME, "wrong-password-value")).toBeNull();
    expect(await authenticateCredentials(EMAIL, "wrong-password-value")).toBeNull();
    expect(await authenticateCredentials("unknown-user", INITIAL)).toBeNull();
    expect(await authenticateCredentials(USERNAME, "")).toBeNull();
  });

  it("resolves the env username to the env email account even without a stored username", async () => {
    const user = await repos.users.createUser({
      name: "مدیر",
      email: EMAIL,
      passwordHash: await hash(INITIAL, 4),
    });
    await repos.roles.grantRole(user.id, "super_admin");
    process.env.ADMIN_USERNAME = ENV.ADMIN_USERNAME;
    process.env.ADMIN_EMAIL = ENV.ADMIN_EMAIL;

    const account = await authenticateCredentials(USERNAME, INITIAL);
    expect(account?.id).toBe(user.id);
    // Identifier match alone never authenticates: wrong password still null.
    expect(await authenticateCredentials(USERNAME, "not-the-password")).toBeNull();
  });

  it("keeps ordinary email login working unchanged", async () => {
    const user = await repos.users.createUser({
      name: "یادگیرنده",
      email: "learner@example.test",
      passwordHash: await hash("learner-password-1", 4),
    });
    const account = await authenticateCredentials("learner@example.test", "learner-password-1");
    expect(account).toEqual({
      id: user.id,
      name: "یادگیرنده",
      email: "learner@example.test",
      mustChangePassword: false,
    });
  });
});

describe("forced first-login password change", () => {
  it("changePassword verifies the current password and clears the flag", async () => {
    const { userId } = await provisionSuperAdminFromEnv({ ...ENV });

    await expect(changePassword(userId, "wrong-current-password", NEW_PASSWORD)).rejects.toBeInstanceOf(
      PasswordChangeError,
    );
    await expect(changePassword(userId, INITIAL, INITIAL)).rejects.toBeInstanceOf(PasswordChangeError);
    await expect(changePassword(userId, INITIAL, "short")).rejects.toBeInstanceOf(PasswordChangeError);

    await changePassword(userId, INITIAL, NEW_PASSWORD);
    const user = await repos.users.findById(userId);
    expect(user?.mustChangePassword).toBe(false);
    expect(await authenticateCredentials(USERNAME, INITIAL)).toBeNull();
    expect(await authenticateCredentials(USERNAME, NEW_PASSWORD)).not.toBeNull();
  });

  it("denies admin access server-side while the change is pending", async () => {
    const { userId } = await provisionSuperAdminFromEnv({ ...ENV });
    authMock.mockResolvedValue(sessionFor(userId));

    const pending = await getAdminAccess();
    expect(pending.status).toBe("forbidden");
    if (pending.status === "forbidden") expect(pending.mustChangePassword).toBe(true);

    await changePassword(userId, INITIAL, NEW_PASSWORD);
    const after = await getAdminAccess();
    expect(after.status).toBe("authorized");
  });
});

describe("canSeeAdminPanel (nav link visibility)", () => {
  it("is true only for an active, already-changed Super Admin session", async () => {
    const { userId } = await provisionSuperAdminFromEnv({ ...ENV });

    // Pending forced change → hidden.
    authMock.mockResolvedValue(sessionFor(userId));
    expect(await canSeeAdminPanel()).toBe(false);

    // After the change → visible.
    await changePassword(userId, INITIAL, NEW_PASSWORD);
    expect(await canSeeAdminPanel()).toBe(true);
  });

  it("is false for a normal user and for guests", async () => {
    const normal = await repos.users.createUser({
      name: "یادگیرنده",
      email: "learner2@example.test",
      passwordHash: await hash("learner-password-1", 4),
    });
    authMock.mockResolvedValue({ user: { id: normal.id, name: "یادگیرنده", email: normal.email } });
    expect(await canSeeAdminPanel()).toBe(false);

    authMock.mockResolvedValue(null);
    expect(await canSeeAdminPanel()).toBe(false);
  });
});
