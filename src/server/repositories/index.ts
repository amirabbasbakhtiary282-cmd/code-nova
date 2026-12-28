// Repository factory — the single seam where the storage driver is chosen.
//
//   DB_DRIVER=postgres → ./postgres.ts (node-postgres → Aiven / Render / Supabase)
//   DB_DRIVER=pglite   → ./postgres.ts (embedded PostgreSQL; local default + tests)
//   DB_DRIVER=sqlite   → ./sqlite.ts   (legacy driver, kept for rollback/import)
//
// With no DB_DRIVER set, a PostgreSQL DATABASE_URL selects postgres, otherwise
// the embedded engine is used. Nothing above this layer knows the difference:
// every consumer depends on ./types.ts only.
import type { DbDriver } from "@/db/pg";
import { resolveDbDriver } from "@/db/pg";
import { createPostgresRepositories } from "./postgres";
import { createSqliteRepositories } from "./sqlite";
import type { AppRepositories } from "./types";

export * from "./types";
export {
  isRepositoryNotFoundError,
  isUniqueViolationError,
  RepositoryNotFoundError,
  RepositoryUnsupportedError,
} from "./errors";

const globalForRepos = globalThis as typeof globalThis & {
  __codenovaRepos?: AppRepositories;
};

/** Which driver the current process will use (throws on an invalid config). */
export function getDbDriver(): DbDriver {
  return resolveDbDriver();
}

export function getRepositories(): AppRepositories {
  if (!globalForRepos.__codenovaRepos) {
    const driver = resolveDbDriver();
    globalForRepos.__codenovaRepos =
      driver === "sqlite" ? createSqliteRepositories() : createPostgresRepositories();
  }
  return globalForRepos.__codenovaRepos;
}

/** Test-only: drop the cached instance so a new driver/config can be picked up. */
export function resetRepositoriesForTests(): void {
  globalForRepos.__codenovaRepos = undefined;
}
