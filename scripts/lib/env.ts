// Shared setup for the operational scripts (db:migrate, db:seed, db:status).
//
// Two rules, both covered by tests/db-script-guards.test.ts:
//
//  1. `.env` is loaded WITHOUT overriding variables that are already set in the
//     environment. A deploy platform's real secrets must always win over a
//     stale local file.
//  2. A write operation (migrate/seed/import) refuses to run against the
//     embedded PGlite engine unless the operator selected it explicitly with
//     DB_DRIVER=pglite. Otherwise a forgotten DATABASE_URL would silently
//     "succeed" against a throwaway database that disappears on restart.
import path from "node:path";
import { config } from "dotenv";
import { DbConfigError, resolveDbDriver, type DbDriver } from "../../src/db/pg";

/** Loads .env (never overriding existing env vars). Returns the file used. */
export function loadEnv(envPath?: string): string {
  const file = envPath ?? path.join(process.cwd(), ".env");
  config({ path: file, override: false, quiet: true });
  return file;
}

/** True when the embedded engine was chosen on purpose rather than by fallback. */
export function pgliteWasExplicitlySelected(): boolean {
  return process.env.DB_DRIVER?.trim().toLowerCase() === "pglite";
}

/**
 * Resolves the driver for a write operation and refuses an implicit embedded
 * database. Explicit DB_DRIVER=pglite is allowed (local experiments, QA
 * scripts, tests).
 */
export function assertWritableDriver(action: string): DbDriver {
  const driver = resolveDbDriver();
  if (driver === "pglite" && !pgliteWasExplicitlySelected()) {
    throw new DbConfigError(
      `Refusing to ${action} against the embedded PGlite engine: no DATABASE_URL is configured, ` +
        "so this would target a throwaway local database instead of your PostgreSQL instance. " +
        "Set DATABASE_URL (and optionally DB_DRIVER=postgres), or opt in explicitly with " +
        "DB_DRIVER=pglite if you really mean the local engine.",
    );
  }
  return driver;
}
