// Fix 7 (real database side) — the driver's unique-violation shape and the
// end-to-end registration behaviour.
import { beforeAll, describe, expect, it } from "vitest";
import { getRepositories, isUniqueViolationError } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { registerUser, RegistrationError, validateRegistrationInput } from "@/server/services/auth-service";

let repos: AppRepositories;

beforeAll(() => {
  repos = getRepositories();
});

function uniqueEmail(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`;
}

describe("validateRegistrationInput bounds", () => {
  const valid = { name: "کاربر", email: "user@example.com", password: "secret-password" };

  it("accepts a normal registration and normalizes the email", () => {
    expect(validateRegistrationInput({ ...valid, email: "  User@Example.COM " }).email).toBe("user@example.com");
  });

  it("rejects over-long names and emails instead of storing unbounded text", () => {
    expect(() => validateRegistrationInput({ ...valid, name: "ن".repeat(101) })).toThrow(RegistrationError);
    expect(() => validateRegistrationInput({ ...valid, email: `${"a".repeat(250)}@example.com` })).toThrow(
      RegistrationError,
    );
  });

  it("rejects passwords over the 72-byte bcrypt limit (UTF-8 aware)", () => {
    // 73 ASCII bytes > 72: bcrypt would silently truncate to the same secret.
    expect(() => validateRegistrationInput({ ...valid, password: "a".repeat(73) })).toThrow(RegistrationError);
    // 19 four-byte emoji = 76 bytes despite being only 38 UTF-16 code units.
    expect(() => validateRegistrationInput({ ...valid, password: "🔑".repeat(19) })).toThrow(RegistrationError);
    // Exactly 72 bytes still works.
    expect(validateRegistrationInput({ ...valid, password: "a".repeat(72) }).password).toHaveLength(72);
  });
});

describe("isUniqueViolationError", () => {
  it("recognises a PostgreSQL 23505 error", () => {
    expect(isUniqueViolationError(Object.assign(new Error("boom"), { code: "23505" }))).toBe(true);
  });

  it("recognises a 23505 wrapped in a cause chain (DrizzleQueryError)", () => {
    const inner = Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
    expect(isUniqueViolationError(new Error("Failed query", { cause: inner }))).toBe(true);
  });

  it("recognises SQLite's UNIQUE constraint message", () => {
    expect(isUniqueViolationError(new Error("UNIQUE constraint failed: users.email"))).toBe(true);
  });

  it("ignores unrelated errors and non-errors", () => {
    expect(isUniqueViolationError(new Error("deadlock detected"))).toBe(false);
    expect(isUniqueViolationError(Object.assign(new Error("x"), { code: "40001" }))).toBe(false);
    expect(isUniqueViolationError(null)).toBe(false);
    expect(isUniqueViolationError("23505")).toBe(false);
  });
});

describe("registration against the real database", () => {
  it("raises a detectable unique violation when the same email is inserted twice", async () => {
    const email = uniqueEmail("dupe");

    await repos.users.createUser({ name: "اول", email, passwordHash: "hash-1" });

    const error = await repos.users
      .createUser({ name: "دوم", email, passwordHash: "hash-2" })
      .then(() => null)
      .catch((caught: unknown) => caught);

    expect(error).not.toBeNull();
    expect(isUniqueViolationError(error)).toBe(true);
  });

  it("returns 'exists' (not a 500) for an email that is already registered", async () => {
    const email = uniqueEmail("taken");
    await registerUser({ name: "کاربر اول", email, password: "secret-password" });

    await expect(registerUser({ name: "کاربر دوم", email, password: "secret-password" })).rejects.toMatchObject({
      code: "exists",
    });
  });

  it("survives two simultaneous registrations of the same email", async () => {
    const email = uniqueEmail("race");

    const results = await Promise.allSettled([
      registerUser({ name: "همزمان ۱", email, password: "secret-password" }),
      registerUser({ name: "همزمان ۲", email, password: "secret-password" }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(RegistrationError);
    expect((rejected[0].reason as RegistrationError).code).toBe("exists");

    // Exactly one account exists for that email.
    const stored = await repos.users.findByEmail(email);
    expect(stored?.email).toBe(email);
  });
});
