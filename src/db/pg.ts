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
//   3. pglite (local fallback)
//
// Safety defaults: schema migration and content seeding run automatically for
// the embedded engine and outside production; on a real server they are opt-in
// (DB_AUTO_MIGRATE=true) so that a deploy does not silently alter a managed
// database — run `npm run db:migrate` (pre-deploy step) instead.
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
import { seedPostgresContent, type SeedCounts } from "./seed.pg";

export type DbDriver = "postgres" | "pglite" | "sqlite";

export class DbConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DbConfigError";
  }
}

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle-pg");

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
};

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
  if (!url) return "pglite";
  if (/^postgres(ql)?:\/\//i.test(url)) return "postgres";
  throw new DbConfigError(
    "DATABASE_URL must be a PostgreSQL connection string (postgresql://…). " +
      "MySQL/MariaDB URLs are no longer supported by the live driver — set DATABASE_URL to the " +
      "PostgreSQL instance or unset it to run the embedded engine.",
  );
}

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

function sslIsRequested(connectionString: string): boolean {
  const explicit = (process.env.DB_SSL ?? "").trim().toLowerCase();
  if (explicit === "true" || explicit === "1" || explicit === "require") return true;
  if (explicit === "false" || explicit === "0" || explicit === "disable") return false;
  try {
    const mode = new URL(connectionString).searchParams.get("sslmode");
    return mode ? mode !== "disable" : false;
  } catch {
    return false;
  }
}

function buildPoolConfig(connectionString: string): PoolConfig {
  const config: PoolConfig = {
    connectionString,
    max: parsePositiveInt(process.env.DB_POOL_MAX, 10, 50),
    // Fail fast instead of hanging a health probe / server action forever.
    connectionTimeoutMillis: parsePositiveInt(process.env.DB_CONNECT_TIMEOUT_MS, 10_000, 60_000),
    idleTimeoutMillis: 30_000,
    application_name: "codenova",
  };

  const ca = process.env.DB_SSL_CA?.trim();
  if (ca) {
    // Full verification against a private CA (Aiven `ca.pem`). The CA is a
    // public certificate, but it is still supplied through the environment —
    // never committed.
    config.ssl = {
      ca,
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  } else if (sslIsRequested(connectionString)) {
    // Managed Postgres usually requires TLS with a certificate the node CA
    // store does not know (Aiven, Supabase pooler). Prefer DB_SSL_CA when
    // available; otherwise encrypt without verification.
    config.ssl = { rejectUnauthorized: false };
  }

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
  return {
    driver: "postgres",
    description: `postgresql://${host}:${port}/${database}`,
    host,
    port,
    database,
    ssl: sslIsRequested(connectionString),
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

export function shouldAutoSeed(): boolean {
  return envFlag("DB_AUTO_SEED") ?? true;
}

/** Applies every pending Drizzle migration from ./drizzle-pg. Idempotent. */
export async function migratePgDatabase(runtime?: PgRuntime): Promise<void> {
  const rt = runtime ?? (await connect());
  if (!fs.existsSync(MIGRATIONS_FOLDER)) {
    throw new Error(
      `PostgreSQL migrations folder not found at ${MIGRATIONS_FOLDER}. ` +
        "Deploy the repository including drizzle-pg/ (or run migrations before starting the app).",
    );
  }
  if (rt.driver === "postgres") {
    await migrateNodePg(rt.db as never, { migrationsFolder: MIGRATIONS_FOLDER });
  } else {
    await migratePglite(rt.db as never, { migrationsFolder: MIGRATIONS_FOLDER });
  }
  rt.migrated = true;
}

/** Upserts the course/lesson/exercise catalog. Idempotent. */
export async function seedPgDatabase(runtime?: PgRuntime): Promise<SeedCounts> {
  const rt = runtime ?? (await connect());
  const counts = await seedPostgresContent(rt.db);
  rt.seeded = counts;
  return counts;
}

async function prepareRuntime(): Promise<PgRuntime> {
  const runtime = await connect();
  if (!runtime.migrated && shouldAutoMigrate(runtime.driver)) {
    await migratePgDatabase(runtime);
  }
  if (!runtime.seeded && shouldAutoSeed()) {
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

export interface DbHealthReport {
  driver: DbDriver;
  target: string;
  reachable: boolean;
  latencyMs?: number;
  migrationsApplied?: number;
  courses?: number;
  seeded?: boolean;
  error?: string;
}

/** Round-trip probe used by /api/health. Never throws, never leaks credentials. */
export async function checkDbHealth(): Promise<DbHealthReport> {
  const started = Date.now();
  const target = getPgTarget();
  const report: DbHealthReport = {
    driver: target.driver,
    target: target.description,
    reachable: false,
  };

  try {
    const db = await getPgDb();
    const courseRows = await db.select({ n: sql<number>`count(*)::int` }).from(schema.courses);
    report.courses = Number(courseRows[0]?.n ?? 0);

    try {
      const migrationRows = await db.execute<{ count: number }>(
        sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
      );
      const first = (migrationRows as unknown as { rows?: Array<{ count: number }> }).rows?.[0];
      if (first) report.migrationsApplied = Number(first.count);
    } catch {
      // Migration bookkeeping table is optional in the report.
    }

    const runtime = globalForPg.__codenovaPgRuntime;
    if (runtime) report.seeded = runtime.seeded !== null;
    report.reachable = true;
    report.latencyMs = Date.now() - started;
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
    report.latencyMs = Date.now() - started;
  }

  return report;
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
