// Live application database — PostgreSQL.
//
// One implementation, two interchangeable engines:
//
//   DB_DRIVER=postgres  → node-postgres (pg) Pool against DATABASE_URL.
//                         Used on Render / Aiven / Supabase / any CI Postgres.
//   DB_DRIVER=pglite    → embedded PostgreSQL (@electric-sql/pglite), i.e. the
//                         real Postgres engine compiled to WASM, running
//                         in-process with a local data directory. This is the
//                         zero-config local default and the engine the test
//                         suite runs against (never a production server).
//   DB_DRIVER=sqlite    → legacy driver, kept for rollback + the one-off
//                         import (src/db/client.ts, untouched).
//
// Driver selection (first match wins):
//   1. DB_DRIVER (explicit)
//   2. DATABASE_URL starting with postgres:// or postgresql://
//   3. pglite (local fallback) — but NEVER in production: a missing
//      DATABASE_URL there is a configuration error, not a silent fallback.
//
// TLS is controlled by exactly three variables — DB_SSL, DB_SSL_CA and
// DB_SSL_REJECT_UNAUTHORIZED. SSL query parameters in DATABASE_URL are read as
// an intent signal and then stripped before the string reaches `pg`, so a URL
// can never override the configured SSL object. Certificate verification is ON
// by default and can only be disabled by explicitly setting
// DB_SSL_REJECT_UNAUTHORIZED=false.
//
// Safety defaults: schema migration runs automatically for the embedded engine
// and outside production; content seeding runs automatically ONLY for the
// embedded engine. Normal requests must never trigger a large seed on a real
// server — run `npm run db:migrate` / `npm run db:seed` as deploy steps.
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { Pool, PoolConfig } from "pg";
import type { PGlite } from "@electric-sql/pglite";
import type { AppPgDatabase } from "./pg-types";
import * as schema from "./schema.pg";
import {
  countPublishedEditorialPosts,
  seedBlogEditorialPosts,
  seedPostgresContent,
  type SeedCounts,
} from "./seed.pg";

export type DbDriver = "postgres" | "pglite" | "sqlite";

export class DbConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DbConfigError";
  }
}

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle-pg");
const DEFAULT_POOL_MAX = 5;
const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

/**
 * Query-string keys that `pg` interprets as TLS configuration. They are removed
 * from the connection string before it is handed to the driver, otherwise
 * `pg-connection-string` would overwrite the SSL object built from DB_SSL*.
 */
const SSL_QUERY_PARAMS = new Set([
  "ssl",
  "sslmode",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslcrl",
  "sslnegotiation",
  "uselibpqcompat",
]);

type DbTarget = {
  driver: DbDriver;
  /** Human readable, credential-free description of where the data lives. */
  description: string;
  host?: string;
  port?: string;
  database?: string;
  dataDir?: string;
  ssl?: boolean;
};

type PgRuntime = {
  driver: DbDriver;
  db: AppPgDatabase;
  target: DbTarget;
  pool: Pool | null;
  pglite: PGlite | null;
  migrated: boolean;
  seeded: SeedCounts | null;
};

const globalForPg = globalThis as typeof globalThis & {
  __codenovaPgRuntime?: PgRuntime;
  __codenovaPgConnecting?: Promise<PgRuntime>;
  /** In-process single-flight guard for migrations (see migratePgDatabase). */
  __codenovaPgMigrating?: Promise<void>;
};

function queryParam(connectionString: string, name: string): string | undefined {
  const qIndex = connectionString.indexOf("?");
  if (qIndex < 0) return undefined;
  for (const pair of connectionString.slice(qIndex + 1).split("&")) {
    const separator = pair.indexOf("=");
    const rawKey = separator === -1 ? pair : pair.slice(0, separator);
    const rawValue = separator === -1 ? "" : pair.slice(separator + 1);
    if (rawKey.trim().toLowerCase() !== name) continue;
    try {
      return decodeURIComponent(rawValue).trim();
    } catch {
      return rawValue.trim();
    }
  }
  return undefined;
}

function isSslQueryParam(pair: string): boolean {
  const separator = pair.indexOf("=");
  const rawKey = separator === -1 ? pair : pair.slice(0, separator);
  let key = rawKey;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    // keep the raw key
  }
  return SSL_QUERY_PARAMS.has(key.trim().toLowerCase());
}

/**
 * Removes TLS-related query parameters (sslmode, ssl, sslrootcert, …) while
 * preserving every other parameter and the exact formatting of the rest of the
 * string. Exported for tests: this is the guarantee that a URL cannot override
 * the SSL object.
 */
export function stripSslParams(connectionString: string): string {
  const qIndex = connectionString.indexOf("?");
  if (qIndex < 0) return connectionString;
  const head = connectionString.slice(0, qIndex);
  const kept = connectionString
    .slice(qIndex + 1)
    .split("&")
    .filter((pair) => pair.length > 0 && !isSslQueryParam(pair));
  return kept.length > 0 ? `${head}?${kept.join("&")}` : head;
}

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

/** DB_SSL accepts 1/true/yes/require/on and 0/false/no/disable/off. */
function envSslEnabled(): boolean | undefined {
  const raw = (process.env.DB_SSL ?? "").trim().toLowerCase();
  if (!raw) return undefined;
  if (["1", "true", "yes", "on", "require"].includes(raw)) return true;
  if (["0", "false", "no", "off", "disable"].includes(raw)) return false;
  throw new DbConfigError(`DB_SSL="${process.env.DB_SSL}" is not recognised. Use true/false (or require/disable).`);
}

/**
 * Whether certificate verification is enabled. Verification is the default:
 * only the literal string "false" disables it — never a URL parameter, never a
 * missing CA file, never a fallback.
 */
export function sslVerificationEnabled(): boolean {
  return (process.env.DB_SSL_REJECT_UNAUTHORIZED ?? "").trim().toLowerCase() !== "false";
}

/**
 * Builds the `pg` pool configuration for a connection string.
 *
 * Rules (covered by tests/db-ssl-config.test.ts):
 *  - the connection string is passed WITHOUT ssl/sslmode-style parameters;
 *  - `sslmode` in the URL can only *request* TLS, it can never disable
 *    verification nor replace the SSL object built here;
 *  - an explicit DB_SSL wins over the URL;
 *  - DB_SSL_CA pins the provider CA and keeps verification on;
 *  - verification is only disabled by DB_SSL_REJECT_UNAUTHORIZED=false.
 */
export function buildPoolConfig(connectionString: string): PoolConfig {
  const urlSslMode = queryParam(connectionString, "sslmode")?.toLowerCase();
  const explicitSsl = envSslEnabled();
  const sslEnabled = explicitSsl ?? (urlSslMode !== undefined && urlSslMode !== "disable");
  const rejectUnauthorized = sslVerificationEnabled();
  const ca = process.env.DB_SSL_CA?.trim();

  const config: PoolConfig = {
    // Never let pg-connection-string re-derive TLS from the URL.
    connectionString: stripSslParams(connectionString),
    max: parsePositiveInt(process.env.DB_POOL_MAX, DEFAULT_POOL_MAX, 50),
    // Fail fast instead of hanging a health probe / server action forever.
    connectionTimeoutMillis: parsePositiveInt(
      process.env.DB_CONNECT_TIMEOUT_MS,
      DEFAULT_CONNECT_TIMEOUT_MS,
      60_000,
    ),
    idleTimeoutMillis: 30_000,
    application_name: "codenova",
  };

  if (!sslEnabled) {
    if (ca) {
      throw new DbConfigError(
        "DB_SSL_CA is set but TLS is disabled (DB_SSL=false). Remove DB_SSL_CA or enable TLS.",
      );
    }
    config.ssl = false;
    return config;
  }

  // A managed provider CA (Aiven ams ca.pem) pins the chain. Without a CA the
  // public root store is used; verification stays on in both cases.
  config.ssl = ca ? { ca, rejectUnauthorized } : { rejectUnauthorized };
  return config;
}

function describePostgresTarget(connectionString: string): DbTarget {
  let host = "unknown";
  let port = "5432";
  let database = "unknown";
  try {
    const url = new URL(connectionString);
    host = url.hostname;
    port = url.port || "5432";
    database = url.pathname.replace(/^\//, "") || "unknown";
  } catch {
    // Unparseable URLs are reported without details on purpose.
  }
  const sslMode = queryParam(connectionString, "sslmode")?.toLowerCase();
  const ssl = envSslEnabled() ?? (sslMode !== undefined && sslMode !== "disable");
  return {
    driver: "postgres",
    description: `postgresql://${host}:${port}/${database}`,
    host,
    port,
    database,
    ssl,
  };
}

function pgliteDataDir(): string {
  const configured = process.env.DB_PGLITE_DIR?.trim();
  if (configured) return configured;
  return path.join(process.cwd(), "data", "pglite");
}

function isMemoryDataDir(dataDir: string): boolean {
  return dataDir === ":memory:" || dataDir === "memory:" || dataDir === "memory";
}

export function resolveDbDriver(): DbDriver {
  const explicit = process.env.DB_DRIVER?.trim().toLowerCase();
  if (explicit && explicit !== "auto") {
    if (explicit === "postgres" || explicit === "postgresql" || explicit === "pg") return "postgres";
    if (explicit === "pglite") return "pglite";
    if (explicit === "sqlite") return "sqlite";
    throw new DbConfigError(
      `DB_DRIVER="${process.env.DB_DRIVER}" is not supported. Use postgres | pglite | sqlite.`,
    );
  }

  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (!url) {
    // Production must never end up on a throwaway embedded database that would
    // silently lose every write on restart.
    if (process.env.NODE_ENV === "production") {
      throw new DbConfigError(
        "DATABASE_URL is required in production. The embedded PGlite engine is a local-only " +
          "fallback and is not selected automatically here. Set DATABASE_URL to the PostgreSQL " +
          "instance (Aiven), or pass DB_DRIVER=pglite explicitly to opt in.",
      );
    }
    return "pglite";
  }
  if (/^postgres(ql)?:\/\//i.test(url)) return "postgres";
  throw new DbConfigError(
    "DATABASE_URL must be a PostgreSQL connection string (postgresql://…). " +
      "MySQL/MariaDB URLs are no longer supported by the live driver — set DATABASE_URL to the " +
      "PostgreSQL instance or unset it to run the embedded engine.",
  );
}

async function createPgliteRuntime(): Promise<PgRuntime> {
  const dataDir = pgliteDataDir();
  const inMemory = isMemoryDataDir(dataDir);
  const { PGlite } = await import("@electric-sql/pglite");

  if (!inMemory) fs.mkdirSync(dataDir, { recursive: true });
  const client = inMemory ? new PGlite() : new PGlite(dataDir);
  await client.waitReady;

  const db = drizzlePglite(client, { schema }) as unknown as AppPgDatabase;
  return {
    driver: "pglite",
    db,
    target: {
      driver: "pglite",
      description: inMemory ? "embedded postgres (in-memory)" : `embedded postgres (${dataDir})`,
      dataDir: inMemory ? ":memory:" : dataDir,
    },
    pool: null,
    pglite: client,
    migrated: false,
    seeded: null,
  };
}

async function createPostgresRuntime(): Promise<PgRuntime> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DbConfigError("DATABASE_URL is required when DB_DRIVER=postgres.");
  }

  const { Pool } = await import("pg");
  const pool = new Pool(buildPoolConfig(connectionString));
  // A background pool error must not crash the server process.
  pool.on("error", (error) => {
    console.error("[db] idle postgres client error:", error instanceof Error ? error.message : error);
  });

  const db = drizzleNodePg(pool, { schema }) as unknown as AppPgDatabase;
  return {
    driver: "postgres",
    db,
    target: describePostgresTarget(connectionString),
    pool,
    pglite: null,
    migrated: false,
    seeded: null,
  };
}

/**
 * Connects without migrating or seeding. Used by `getPgDb` (which then decides
 * what to prepare) and by the read-only health probe, which must never write.
 */
async function connect(): Promise<PgRuntime> {
  if (globalForPg.__codenovaPgRuntime) return globalForPg.__codenovaPgRuntime;
  if (globalForPg.__codenovaPgConnecting) return globalForPg.__codenovaPgConnecting;

  const driver = resolveDbDriver();
  if (driver === "sqlite") {
    throw new DbConfigError(
      "The PostgreSQL client was requested while DB_DRIVER=sqlite. " +
        "Use getRepositories() for driver-agnostic access, or the legacy src/db/client.ts.",
    );
  }

  const connecting = (async () => {
    const runtime = driver === "pglite" ? await createPgliteRuntime() : await createPostgresRuntime();
    globalForPg.__codenovaPgRuntime = runtime;
    return runtime;
  })();

  globalForPg.__codenovaPgConnecting = connecting;
  try {
    return await connecting;
  } finally {
    globalForPg.__codenovaPgConnecting = undefined;
  }
}

function envFlag(name: string): boolean | undefined {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return undefined;
  if (raw === "true" || raw === "1" || raw === "yes") return true;
  if (raw === "false" || raw === "0" || raw === "no") return false;
  return undefined;
}

export function shouldAutoMigrate(driver: DbDriver): boolean {
  const flag = envFlag("DB_AUTO_MIGRATE");
  if (flag !== undefined) return flag;
  // The embedded engine is a local artifact — creating its schema is expected.
  // A managed server is someone else's data: migrate through an explicit step.
  if (driver === "pglite") return true;
  return process.env.NODE_ENV !== "production";
}

/**
 * Content seeding is a migrate-time operation, not a request-time side effect.
 * Only the embedded engine seeds itself (unchanged local development
 * behaviour); a real PostgreSQL database must be seeded explicitly with
 * `npm run db:seed`, so an ordinary HTTP request can never start a large
 * upsert of 10 courses / 82 lessons / 164 exercises.
 */
export function shouldAutoSeed(driver: DbDriver): boolean {
  const flag = envFlag("DB_AUTO_SEED");
  if (flag !== undefined) return flag;
  return driver === "pglite";
}

/**
 * Advisory lock key for schema migrations. A single fixed key means every
 * CodeNova process (Render instance, manual deploy step, CI job) queues on the
 * same lock. It is deliberately NOT derived from the database name, so two
 * services that share a database can never migrate it concurrently either.
 */
export const MIGRATION_ADVISORY_LOCK_KEY = 6_842_117;

/** Minimal client surface `withMigrationLock` needs (pg Client or a fake in tests). */
export interface MigrationLockClient {
  query(text: string, values?: unknown[]): Promise<{ rows?: Array<Record<string, unknown>> }>;
}

export interface MigrationLockOptions {
  /** Total time to wait for the lock before failing loudly. */
  timeoutMs?: number;
  /** Delay between `pg_try_advisory_lock` attempts. */
  pollMs?: number;
  /** Injectable clock/sleep so the timeout path is testable without waiting. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_LOCK_TIMEOUT_MS = 180_000;
const DEFAULT_LOCK_POLL_MS = 1_000;

/**
 * Runs `fn` while holding a PostgreSQL session-level advisory lock.
 *
 * Why not just let Drizzle migrate? Two Render instances (or a deploy that
 * overlaps a restart) would both run `CREATE TABLE`/`ALTER TABLE` and one would
 * fail with "relation already exists" half-way through. Drizzle records applied
 * migrations but does not serialise concurrent migrators, so the lock lives
 * here, around the official migrator.
 *
 * The lock is taken with `pg_try_advisory_lock` in a bounded loop (so a stuck
 * holder fails a deploy loudly instead of hanging it forever) on a dedicated
 * connection, and always released in a `finally`.
 */
export async function withMigrationLock<T>(
  client: MigrationLockClient,
  fn: () => Promise<T>,
  options: MigrationLockOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const pollMs = options.pollMs ?? DEFAULT_LOCK_POLL_MS;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const deadline = now() + timeoutMs;

  let acquired = false;
  let waitedMs = 0;
  while (!acquired) {
    const result = await client.query("select pg_try_advisory_lock($1) as locked", [MIGRATION_ADVISORY_LOCK_KEY]);
    acquired = Boolean(result.rows?.[0]?.locked);
    if (acquired) break;
    if (now() >= deadline) {
      throw new Error(
        `Timed out after ${timeoutMs}ms waiting for the PostgreSQL migration advisory lock ` +
          `(key ${MIGRATION_ADVISORY_LOCK_KEY}). Another instance is migrating, or a previous run died ` +
          "while holding the lock (check pg_locks / pg_stat_activity); the deploy was stopped instead of " +
          "migrating concurrently.",
      );
    }
    waitedMs += pollMs;
    await sleep(pollMs);
  }

  if (waitedMs > 0) {
    console.log(`[db] migration lock acquired after waiting ${waitedMs}ms`);
  }

  try {
    return await fn();
  } finally {
    try {
      await client.query("select pg_advisory_unlock($1)", [MIGRATION_ADVISORY_LOCK_KEY]);
    } catch (error) {
      // The session is about to be released anyway, which drops session locks;
      // log it so a broken pool connection does not pass silently.
      console.error("[db] failed to release the migration advisory lock:", error instanceof Error ? error.message : error);
    }
  }
}

async function migrateWithPostgresLock(rt: PgRuntime): Promise<void> {
  const pool = rt.pool;
  if (!pool) {
    throw new DbConfigError("The PostgreSQL runtime has no connection pool; cannot take the migration lock.");
  }
  const client = await pool.connect();
  try {
    await withMigrationLock(
      {
        query: async (text, values) => {
          const result = await client.query(text, values as unknown[] | undefined);
          return { rows: result.rows as Array<Record<string, unknown>> };
        },
      },
      () => migrateNodePg(rt.db as never, { migrationsFolder: MIGRATIONS_FOLDER }),
      { timeoutMs: parsePositiveInt(process.env.DB_MIGRATION_LOCK_TIMEOUT_MS, DEFAULT_LOCK_TIMEOUT_MS, 1_800_000) },
    );
  } finally {
    client.release();
  }
}

/**
 * Applies every pending Drizzle migration from ./drizzle-pg through the
 * official Drizzle migrator. Idempotent, and safe to call concurrently:
 *
 *   • inside one process, callers share a single in-flight promise
 *     (single-flight), so the migrator never runs twice concurrently;
 *   • across processes/instances, PostgreSQL callers serialise on an advisory
 *     lock (`withMigrationLock`), so the second instance waits and then sees
 *     "nothing pending".
 *
 * The embedded engine (PGlite) is single-process by design, so single-flight is
 * its serialisation; a file-backed PGlite directory is never shared between
 * processes.
 */
export async function migratePgDatabase(runtime?: PgRuntime): Promise<void> {
  if (globalForPg.__codenovaPgMigrating) return globalForPg.__codenovaPgMigrating;

  const run = (async () => {
    const rt = runtime ?? (await connect());
    if (!fs.existsSync(MIGRATIONS_FOLDER)) {
      throw new Error(
        `PostgreSQL migrations folder not found at ${MIGRATIONS_FOLDER}. ` +
          "Deploy the repository including drizzle-pg/ (or run migrations before starting the app).",
      );
    }
    if (rt.driver === "postgres") {
      await migrateWithPostgresLock(rt);
    } else {
      await migratePglite(rt.db as never, { migrationsFolder: MIGRATIONS_FOLDER });
    }
    rt.migrated = true;
  })();

  globalForPg.__codenovaPgMigrating = run;
  try {
    await run;
  } finally {
    globalForPg.__codenovaPgMigrating = undefined;
  }
}

/** Upserts the course/lesson/exercise catalog. Idempotent. */
export async function seedPgDatabase(runtime?: PgRuntime): Promise<SeedCounts> {
  const rt = runtime ?? (await connect());
  const counts = await seedPostgresContent(rt.db);
  rt.seeded = counts;
  return counts;
}

export type BlogSeedCounts = { blogArticles: number; publishedEditorial: number };

/**
 * Blog-only seed: ensures the editorial author/profile and upserts every
 * Nova Blog editorial article as published (idempotent by slug). Deliberately
 * does NOT mark the runtime as fully seeded — courses/lessons/exercises are
 * untouched and remain the full seed's job.
 */
export async function seedPgBlogDatabase(runtime?: PgRuntime): Promise<BlogSeedCounts> {
  const rt = runtime ?? (await connect());
  const blogArticles = await seedBlogEditorialPosts(rt.db);
  const publishedEditorial = await countPublishedEditorialPosts(rt.db);
  return { blogArticles, publishedEditorial };
}

async function prepareRuntime(): Promise<PgRuntime> {
  const runtime = await connect();
  if (!runtime.migrated && shouldAutoMigrate(runtime.driver)) {
    await migratePgDatabase(runtime);
  }
  if (!runtime.seeded && shouldAutoSeed(runtime.driver)) {
    await seedPgDatabase(runtime);
  }
  return runtime;
}

/**
 * The application database handle. Connects on first use, applies migrations
 * and seeds content per the rules above. Throws when the database is
 * unreachable so callers surface a real error instead of empty data.
 */
export async function getPgDb(): Promise<AppPgDatabase> {
  const runtime = await prepareRuntime();
  return runtime.db;
}

export function getPgTarget(): DbTarget {
  const runtime = globalForPg.__codenovaPgRuntime;
  if (runtime) return runtime.target;
  try {
    const driver = resolveDbDriver();
    if (driver === "postgres") return describePostgresTarget(process.env.DATABASE_URL?.trim() ?? "");
    if (driver === "pglite") {
      const dataDir = pgliteDataDir();
      const inMemory = isMemoryDataDir(dataDir);
      return {
        driver,
        description: inMemory ? "embedded postgres (in-memory)" : `embedded postgres (${dataDir})`,
        dataDir: inMemory ? ":memory:" : dataDir,
      };
    }
    return { driver, description: "sqlite (legacy driver)" };
  } catch (error) {
    return { driver: "postgres", description: error instanceof Error ? error.message : "unknown target" };
  }
}

export interface DbProbe {
  driver: DbDriver;
  /** Credential-free target description. CLI/diagnostics ONLY — never public. */
  target: string;
  reachable: boolean;
  /** True once at least one Drizzle migration is recorded. */
  schemaReady: boolean;
  latencyMs: number;
  migrationsApplied?: number;
  courses?: number;
  /** Raw driver error. Server-side diagnostics ONLY — never public. */
  error?: string;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: unknown })?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/**
 * Connection for read-only diagnostics (schema verification, `db:verify`).
 *
 * Deliberately bypasses `prepareRuntime`: a verification step must never
 * migrate or seed as a side effect — it reports the schema it actually found.
 */
export async function getPgDiagnosticDb(): Promise<AppPgDatabase> {
  const runtime = await connect();
  return runtime.db;
}

/**
 * Read-only connectivity probe. It opens (or reuses) a connection and runs
 * SELECTs only — it never migrates, never seeds and never writes. This is what
 * /api/health and `npm run db:status` use.
 */
export async function probePgDb(): Promise<DbProbe> {
  const started = Date.now();
  const target = getPgTarget();
  const probe: DbProbe = {
    driver: target.driver,
    target: target.description,
    reachable: false,
    schemaReady: false,
    latencyMs: 0,
  };

  try {
    const runtime = await connect();
    await runtime.db.execute(sql`select 1 as ok`);
    probe.reachable = true;

    try {
      const rows = rowsOf<{ count: number | string }>(
        await runtime.db.execute(sql`select count(*)::int as count from drizzle.__drizzle_migrations`),
      );
      const applied = Number(rows[0]?.count ?? 0);
      probe.migrationsApplied = Number.isFinite(applied) ? applied : 0;
      // Recorded migrations alone do not prove the schema is usable (a crash
      // between DDL and bookkeeping, a restored partial dump, a manual drop).
      // Require the core table every request path depends on.
      if ((probe.migrationsApplied ?? 0) > 0) {
        const core = rowsOf<{ name: string | null }>(await runtime.db.execute(sql`select to_regclass('public.users')::text as name`));
        probe.schemaReady = Boolean(core[0]?.name);
      }
    } catch {
      // Migration bookkeeping table missing → database reachable but not migrated.
    }

    try {
      const rows = rowsOf<{ count: number | string }>(
        await runtime.db.execute(sql`select count(*)::int as count from courses`),
      );
      probe.courses = Number(rows[0]?.count ?? 0);
    } catch {
      // Catalog not seeded yet; not a health failure by itself.
    }
  } catch (error) {
    probe.error = error instanceof Error ? error.message : String(error);
  }

  probe.latencyMs = Date.now() - started;
  return probe;
}

/** Releases the pool / embedded engine. Used by scripts and tests, not by the app. */
export async function closePg(): Promise<void> {
  const runtime = globalForPg.__codenovaPgRuntime;
  globalForPg.__codenovaPgRuntime = undefined;
  globalForPg.__codenovaPgConnecting = undefined;
  if (!runtime) return;
  if (runtime.pool) await runtime.pool.end();
  if (runtime.pglite) await runtime.pglite.close();
}
