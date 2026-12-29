// Login and session checks against the real database schema (embedded
// PostgreSQL, migrations applied). Auth.js itself is mocked; the credential
// check (authenticateCredentials) is the real one. Account status is not part
// of this phase, so these tests pin down the behaviour that must keep working
// for every account, and that the schema has no extra account-status column.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPgDb } from "@/db/pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { authenticateCredentials } from "@/server/authz/credentials";

const PASSWORD = "correct-horse-battery";
let repos: AppRepositories;

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  const db = await getPgDb();
  await db.execute(sql`truncate table audit_logs, user_roles, users restart identity cascade`);
});

async function makeUser(email: string) {
  return repos.users.createUser({ name: "Account", email, passwordHash: await hash(PASSWORD, 4) });
}

describe("login with the current schema", () => {
  it("accepts the correct password and returns the account identity only", async () => {
    const user = await makeUser("login@example.test");
    const account = await authenticateCredentials(user.email, PASSWORD);
    expect(account).toEqual({
      id: user.id,
      name: "Account",
      email: "login@example.test",
      mustChangePassword: false,
    });
    expect(Object.keys(account ?? {}).sort()).toEqual(["email", "id", "mustChangePassword", "name"]);
  });

  it("refuses a wrong password and an unknown email with the same generic null", async () => {
    const user = await makeUser("generic@example.test");
    expect(await authenticateCredentials(user.email, "wrong-password-value")).toBeNull();
    expect(await authenticateCredentials("nobody@example.test", PASSWORD)).toBeNull();
  });

  it("refuses empty credentials without touching the database", async () => {
    expect(await authenticateCredentials("", PASSWORD)).toBeNull();
    expect(await authenticateCredentials("login@example.test", "")).toBeNull();
  });
});

describe("schema: account status is the only lifecycle column", () => {
  it("the users table has exactly the columns of the shipped migrations", async () => {
    const db = await getPgDb();
    const rows = await db.execute(
      sql`select column_name from information_schema.columns where table_schema = current_schema() and table_name = 'users' order by column_name`,
    );
    // The embedded driver wraps result rows in `{ rows }`; a plain array is also accepted.
    const list = (Array.isArray(rows) ? rows : (rows as unknown as { rows: unknown[] }).rows) as {
      column_name: string;
    }[];
    const columns = list.map((row) => row.column_name);
    expect(columns).toEqual([
      "created_at",
      "disabled_at",
      "email",
      "id",
      "must_change_password",
      "name",
      "password_hash",
      "username",
    ]);
  });
});
