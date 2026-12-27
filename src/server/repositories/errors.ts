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

/** Bundlers may duplicate this class across Next.js route chunks. */
export function isRepositoryNotFoundError(error: unknown): error is RepositoryNotFoundError {
  return error instanceof Error && error.name === "RepositoryNotFoundError";
}
