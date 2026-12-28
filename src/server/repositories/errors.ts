// Driver-independent repository errors.
//
// These live in their own module so every implementation (PostgreSQL, legacy
// SQLite, and the reference Prisma path) can share the exact same class
// identity. `RepositoryNotFoundError` means "the referenced course/lesson/
// exercise does not exist" — callers translate it into a 404-style response.
export class RepositoryNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepositoryNotFoundError";
  }
}

/** The active driver does not implement this capability (e.g. legacy SQLite). */
export class RepositoryUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepositoryUnsupportedError";
  }
}

/** Bundlers may duplicate this class across Next.js route chunks. */
export function isRepositoryNotFoundError(error: unknown): error is RepositoryNotFoundError {
  return error instanceof Error && error.name === "RepositoryNotFoundError";
}

/** PostgreSQL SQLSTATE for unique_violation. */
export const PG_UNIQUE_VIOLATION = "23505";

/**
 * Detects a unique-constraint violation from any of the drivers in this repo:
 *  - PostgreSQL (`pg`): error.code === "23505" (drizzle may wrap it in `cause`),
 *  - embedded PGlite: same SQLSTATE on the thrown error,
 *  - legacy SQLite/better-sqlite3: "UNIQUE constraint failed: …" message.
 *
 * Used to turn a lost registration race into the same "email already exists"
 * response the pre-check produces, instead of a 500.
 */
export function isUniqueViolationError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current && typeof current === "object" && !seen.has(current); depth += 1) {
    seen.add(current);
    const record = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (String(record.code ?? "") === PG_UNIQUE_VIOLATION) return true;
    if (
      typeof record.message === "string" &&
      /duplicate key value violates unique constraint|unique constraint failed/i.test(record.message)
    ) {
      return true;
    }
    current = record.cause;
  }

  return false;
}
