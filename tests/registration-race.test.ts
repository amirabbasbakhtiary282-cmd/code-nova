// Fix 7 — a lost registration race must not become a 500.
//
// Two requests can both pass the "does this email exist?" pre-check and then
// race on the unique index. The losing insert raises SQLSTATE 23505, which the
// auth service must translate into the same "email already exists" answer.
//
// The repository factory is mocked so the race path is forced deterministically
// (the real-database variant lives in tests/auth-registration.test.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createUserMock } = vi.hoisted(() => ({
  createUserMock: vi.fn(async () => {
    const error = new Error('duplicate key value violates unique constraint "users_email_unique"');
    (error as Error & { code?: string }).code = "23505";
    throw error;
  }),
}));

vi.mock("@/server/repositories", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/repositories")>();
  return {
    ...actual,
    getRepositories: () => ({
      users: {
        createUser: createUserMock,
        // The pre-check passes: this is the race.
        findByEmail: async () => null,
        findById: async () => null,
      },
      audit: { log: async () => {} },
    }),
  };
});

const { registerUser, RegistrationError } = await import("@/server/services/auth-service");

beforeEach(() => {
  createUserMock.mockClear();
});

describe("registration unique violation", () => {
  it("maps a 23505 insert failure to the 'email already exists' error", async () => {
    await expect(
      registerUser({ name: "کاربر تکراری", email: "race@example.invalid", password: "secret-password" }),
    ).rejects.toBeInstanceOf(RegistrationError);

    await expect(
      registerUser({ name: "کاربر تکراری", email: "race@example.invalid", password: "secret-password" }),
    ).rejects.toMatchObject({ code: "exists" });

    expect(createUserMock).toHaveBeenCalledTimes(2);
  });

  it("does not swallow unrelated database errors", async () => {
    createUserMock.mockImplementationOnce(async () => {
      throw new Error("connection terminated unexpectedly");
    });

    await expect(
      registerUser({ name: "کاربر", email: "boom@example.invalid", password: "secret-password" }),
    ).rejects.toThrow(/connection terminated/);
  });
});
