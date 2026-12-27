// Verifies that the application's session reader (src/auth.ts → auth()) treats a
// disabled or deleted account as signed out, even while its JWT cookie is still
// valid. Auth.js itself is mocked; the account-status check is the real one.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { auth } from "@/auth";
import { authenticateCredentials } from "@/server/authz/credentials";

const { nextAuthSessionMock } = vi.hoisted(() => ({ nextAuthSessionMock: vi.fn() }));

vi.mock("next-auth", () => ({
  default: () => ({ handlers: {}, auth: nextAuthSessionMock, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({ id: "credentials" }) }));

let repos: AppRepositories;

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  nextAuthSessionMock.mockReset();
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
});

async function makeUser(email: string) {
  return repos.users.createUser({ name: "Account", email, passwordHash: await hash("correct-horse-battery", 4) });
}

describe("auth(): account status is enforced on every session read", () => {
  it("returns the session for an active account", async () => {
    const user = await makeUser("active@example.test");
    nextAuthSessionMock.mockResolvedValue({ user: { id: String(user.id), name: "A", email: user.email } });
    const session = await auth();
    expect(session?.user?.id).toBe(String(user.id));
  });

  it("returns null when the JWT points at a disabled account", async () => {
    const user = await makeUser("disabled@example.test");
    nextAuthSessionMock.mockResolvedValue({ user: { id: String(user.id), name: "A", email: user.email } });
    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${user.id}`);
    expect(await auth()).toBeNull();
  });

  it("returns null when the JWT points at a deleted account", async () => {
    nextAuthSessionMock.mockResolvedValue({ user: { id: "999999", name: "Gone", email: "gone@example.test" } });
    expect(await auth()).toBeNull();
  });

  it("returns null for a session without a user id", async () => {
    nextAuthSessionMock.mockResolvedValue({ user: { name: "No id" } });
    expect(await auth()).toBeNull();
    nextAuthSessionMock.mockResolvedValue(null);
    expect(await auth()).toBeNull();
  });
});

describe("login: disabled accounts cannot obtain a session", () => {
  it("rejects the correct password for a disabled account with the same generic null", async () => {
    const user = await makeUser("login-disabled@example.test");
    expect(await authenticateCredentials(user.email, "correct-horse-battery")).not.toBeNull();
    const db = await getPgDb();
    await db.execute(sql`update users set disabled_at = now() where id = ${user.id}`);
    expect(await authenticateCredentials(user.email, "correct-horse-battery")).toBeNull();
    expect(await authenticateCredentials(user.email, "wrong-password-value")).toBeNull();
  });
});
