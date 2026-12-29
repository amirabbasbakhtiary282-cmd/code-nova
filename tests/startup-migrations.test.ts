// Production start-up gate: migrate → verify → serve.
//
// These tests reproduce the real incident ("relation novaverse_profiles does not
// exist", PostgreSQL 42P01) on a throwaway embedded PostgreSQL directory and
// assert that:
//   • an older database is upgraded by the explicit migration command, with
//     DB_AUTO_MIGRATE=false (the production value) still working;
//   • re-running is a no-op and never touches existing rows;
//   • verification passes only when the full schema — including all 14 NovaVerse
//     tables, their indexes/constraints and a queryable novaverse_profiles — is
//     present, and names exactly what is missing otherwise;
//   • a half-migrated database (bookkeeping says applied, table gone) is caught;
//   • an unreachable database and a failed migration both abort the start-up
//     chain BEFORE `next start` runs;
//   • concurrent migrators are serialised (single-flight in-process; PostgreSQL
//     advisory lock across processes).
//
// The embedded engine (PGlite) is a real PostgreSQL build, so the migration SQL,
// information_schema/pg_catalog queries and the verifier are exercised for real.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closePg,
  getPgDiagnosticDb,
  migratePgDatabase,
  MIGRATION_ADVISORY_LOCK_KEY,
  withMigrationLock,
  type MigrationLockClient,
} from "@/db/pg";
import {
  EXPECTED_TABLES,
  NOVAVERSE_TABLES,
  readMigrationJournal,
  verifySchema,
} from "@/db/schema-verify";

const repoRoot = process.cwd();
const journal = readMigrationJournal();

let dataDir = "";

function usePgliteDir(dir: string): void {
  process.env.DB_DRIVER = "pglite";
  process.env.DB_PGLITE_DIR = dir;
  // Production values: request-time auto-migration/seed stays OFF. The startup
  // gate must still migrate explicitly — that is the whole point.
  process.env.DB_AUTO_MIGRATE = "false";
  process.env.DB_AUTO_SEED = "false";
  delete process.env.DATABASE_URL;
}

async function db() {
  return getPgDiagnosticDb();
}

async function tableNames(): Promise<string[]> {
  const result = await (await db()).execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
  );
  return ((result as unknown as { rows: Array<{ table_name: string }> }).rows ?? []).map((row) => row.table_name);
}

async function countUsers(): Promise<number> {
  const result = await (await db()).execute<{ count: number }>(sql`select count(*)::int as count from users`);
  return Number(((result as unknown as { rows: Array<{ count: number }> }).rows ?? [])[0]?.count ?? 0);
}

async function insertUser(name: string): Promise<number> {
  const result = await (await db()).execute<{ id: number }>(sql`
    insert into users (name, email, password_hash)
    values (${name}, ${`${name}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`}, 'x')
    returning id
  `);
  return Number(((result as unknown as { rows: Array<{ id: number }> }).rows ?? [])[0]?.id);
}

function runCommand(command: string, args: string[], env: Record<string, string>, timeoutMs = 120_000) {
  return new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(command, args, { cwd: repoRoot, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

beforeAll(async () => {
  await closePg();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-startup-"));
  usePgliteDir(dataDir);
});

afterAll(async () => {
  await closePg();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("startup migration gate", () => {
  it("repairs an unmigrated production-like database with DB_AUTO_MIGRATE=false, without seeding", async () => {
    const before = await verifySchema(await db());
    expect(before.ok).toBe(false);
    expect(before.missing.join(" ")).toContain("users");

    // The explicit command (same code path as `npm run db:migrate`).
    await migratePgDatabase();

    const after = await verifySchema(await db());
    expect(after.missing).toEqual([]);
    expect(after.ok).toBe(true);
    expect(after.migration.applied).toBe(journal.length);
    expect(after.migration.latestExpectedTag).toBe(journal[journal.length - 1].tag);
    expect(after.migration.latestAppliedHashMatches).toBe(true);

    // Migration must not seed content (that is `npm run db:seed`, a deploy-time
    // decision) and must not create rows out of nowhere.
    const courses = await (await db()).execute<{ count: number }>(sql`select count(*)::int as count from courses`);
    expect(Number(((courses as unknown as { rows: Array<{ count: number }> }).rows ?? [])[0]?.count)).toBe(0);
    expect(await countUsers()).toBe(0);
  }, 120_000);

  it("upgrades a database that stopped at migration 0009 and keeps existing rows intact", async () => {
    const userId = await insertUser("pre-novaverse");
    await (await db()).execute(sql`insert into audit_logs (user_id, action) values (${userId}, 'pre-0010')`);
    const usersBefore = await countUsers();

    // Simulate production before the NovaVerse migration: 0000–0009 applied,
    // 0010 absent (tables dropped AND its bookkeeping row removed).
    for (const table of NOVAVERSE_TABLES) {
      await (await db()).execute(sql.raw(`drop table if exists "${table}" cascade`));
    }
    const latestHash = journal[journal.length - 1].hash;
    await (await db()).execute(sql`delete from drizzle.__drizzle_migrations where hash = ${latestHash}`);

    const broken = await verifySchema(await db());
    expect(broken.ok).toBe(false);
    expect(broken.missing).toEqual(expect.arrayContaining(["novaverse_profiles", "novaverse_xp_events"]));
    expect(broken.missing.join(" ")).toContain("pending migrations");

    await migratePgDatabase();

    const repaired = await verifySchema(await db());
    expect(repaired.missing).toEqual([]);
    expect(repaired.ok).toBe(true);

    const names = await tableNames();
    for (const table of NOVAVERSE_TABLES) expect(names).toContain(table);
    // Existing data survived the migration.
    expect(await countUsers()).toBe(usersBefore);
    const audit = await (await db()).execute<{ count: number }>(
      sql`select count(*)::int as count from audit_logs where action = 'pre-0010'`,
    );
    expect(Number(((audit as unknown as { rows: Array<{ count: number }> }).rows ?? [])[0]?.count)).toBe(1);
  }, 120_000);

  it("re-running the migration is a no-op and preserves data", async () => {
    const userId = await insertUser("idempotent");
    await (await db()).execute(sql`
      insert into novaverse_profiles (user_id, season_id, xp_total, coins)
      values (${userId}, 's1', 120, 30)
    `);
    const usersBefore = await countUsers();

    await migratePgDatabase();
    await migratePgDatabase();

    const verification = await verifySchema(await db());
    expect(verification.ok).toBe(true);
    expect(verification.migration.applied).toBe(journal.length);
    expect(await countUsers()).toBe(usersBefore);
    const profile = await (await db()).execute<{ xp_total: number }>(
      sql`select xp_total from novaverse_profiles where user_id = ${userId}`,
    );
    expect(Number(((profile as unknown as { rows: Array<{ xp_total: number }> }).rows ?? [])[0]?.xp_total)).toBe(120);
  }, 120_000);

  it("fails verification, naming the table, when one NovaVerse table is missing", async () => {
    await (await db()).execute(sql`drop table if exists "novaverse_profiles" cascade`);

    const verification = await verifySchema(await db());
    expect(verification.ok).toBe(false);
    expect(verification.missing).toContain("novaverse_profiles");
    const tableCheck = verification.checks.find((check) => check.id === "novaverse-tables");
    expect(tableCheck?.ok).toBe(false);
    expect(tableCheck?.missing).toContain("novaverse_profiles");
    // The specific "queryable" check must fail too, not just the table list.
    expect(verification.checks.find((check) => check.id === "novaverse-profiles")?.ok).toBe(false);

    // Restoring through the official migrator is not possible once 0010 is
    // recorded — this is the half-migrated state, and the verifier must keep
    // rejecting it rather than pretending a no-op migrate fixed it.
    await migratePgDatabase();
    const stillBroken = await verifySchema(await db());
    expect(stillBroken.ok).toBe(false);
    expect(stillBroken.missing).toContain("novaverse_profiles");

    // Documented recovery for a partially applied 0010 (an operator decision,
    // never automatic): remove every object the partial migration created, drop
    // its bookkeeping row, then re-run the official migrator. Re-running 0010
    // without that cleanup fails with 42P07 "relation already exists" — which is
    // exactly why the gate aborts instead of retrying destructively.
    for (const table of NOVAVERSE_TABLES) {
      await (await db()).execute(sql.raw(`drop table if exists "${table}" cascade`));
    }
    const latestHash = journal[journal.length - 1].hash;
    await (await db()).execute(sql`delete from drizzle.__drizzle_migrations where hash = ${latestHash}`);
    await migratePgDatabase();
    const restored = await verifySchema(await db());
    expect(restored.missing).toEqual([]);
    expect(restored.ok).toBe(true);
  }, 120_000);

  it("serialises concurrent migrators in one process (single-flight)", async () => {
    // A brand-new directory: three simultaneous calls must produce exactly one
    // migration run and no "relation already exists" failure.
    const concurrentDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-concurrent-"));
    try {
      await closePg();
      usePgliteDir(concurrentDir);

      const results = await Promise.allSettled([migratePgDatabase(), migratePgDatabase(), migratePgDatabase()]);
      expect(results.every((result) => result.status === "fulfilled")).toBe(true);

      const verification = await verifySchema(await db());
      expect(verification.ok).toBe(true);
      expect(verification.migration.applied).toBe(journal.length);
    } finally {
      await closePg();
      usePgliteDir(dataDir);
      fs.rmSync(concurrentDir, { recursive: true, force: true });
    }
  }, 180_000);
});

describe("advisory lock protocol", () => {
  it("waits while the lock is held by another instance, then unlocks exactly once", async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    let attempts = 0;
    const client: MigrationLockClient = {
      async query(text, values) {
        calls.push({ text, values });
        if (text.includes("pg_try_advisory_lock")) {
          attempts += 1;
          return { rows: [{ locked: attempts >= 3 }] };
        }
        return { rows: [{ pg_advisory_unlock: true }] };
      },
    };

    let slept = 0;
    const value = await withMigrationLock(client, async () => "migrated", {
      timeoutMs: 10_000,
      pollMs: 100,
      sleep: async (ms) => {
        slept += ms;
      },
    });

    expect(value).toBe("migrated");
    expect(attempts).toBe(3);
    expect(slept).toBe(200);
    expect(calls.filter((call) => call.text.includes("pg_try_advisory_lock")).length).toBe(3);
    const unlock = calls.filter((call) => call.text.includes("pg_advisory_unlock"));
    expect(unlock).toHaveLength(1);
    expect(unlock[0].values).toEqual([MIGRATION_ADVISORY_LOCK_KEY]);
    expect(calls[0].values).toEqual([MIGRATION_ADVISORY_LOCK_KEY]);
  });

  it("fails loudly (and never runs the migrator) when the lock cannot be acquired in time", async () => {
    let migratorRan = false;
    let clock = 0;
    const client: MigrationLockClient = {
      async query(text) {
        if (text.includes("pg_try_advisory_lock")) return { rows: [{ locked: false }] };
        return { rows: [] };
      },
    };

    await expect(
      withMigrationLock(
        client,
        async () => {
          migratorRan = true;
        },
        {
          timeoutMs: 1_000,
          pollMs: 100,
          now: () => clock,
          sleep: async (ms) => {
            clock += ms;
          },
        },
      ),
    ).rejects.toThrow(/Timed out after 1000ms waiting for the PostgreSQL migration advisory lock/);
    expect(migratorRan).toBe(false);
  });

  it("still releases the lock when the migrator throws, and surfaces the error", async () => {
    let unlocked = false;
    const client: MigrationLockClient = {
      async query(text) {
        if (text.includes("pg_try_advisory_lock")) return { rows: [{ locked: true }] };
        if (text.includes("pg_advisory_unlock")) {
          unlocked = true;
          return { rows: [{ pg_advisory_unlock: true }] };
        }
        return { rows: [] };
      },
    };

    await expect(
      withMigrationLock(client, async () => {
        throw new Error("migration exploded");
      }),
    ).rejects.toThrow("migration exploded");
    expect(unlocked).toBe(true);
  });
});

describe("start-up chain commands", () => {
  it("runs `npm run db:migrate` then `npm run db:verify` against a real database file", async () => {
    const chainDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-chain-"));
    const env = {
      DB_DRIVER: "pglite",
      DB_PGLITE_DIR: chainDir,
      DB_AUTO_MIGRATE: "false",
      DB_AUTO_SEED: "false",
      DATABASE_URL: "",
    };
    try {
      // DB_AUTO_MIGRATE=false must NOT block the explicit command.
      const migrate = await runCommand("npm", ["run", "db:migrate"], env);
      expect(migrate.output).toContain("all pending migrations applied");
      expect(migrate.code).toBe(0);

      const verify = await runCommand("npm", ["run", "db:verify"], env);
      expect(verify.code).toBe(0);
      expect(verify.output).toContain("schema verification: PASSED");
      expect(verify.output).toContain("novaverse_profiles queryable");
    } finally {
      fs.rmSync(chainDir, { recursive: true, force: true });
    }
  }, 180_000);

  it("exits non-zero from db:verify on an unmigrated database, naming the missing structure", async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-empty-"));
    try {
      const verify = await runCommand("npm", ["run", "db:verify"], {
        DB_DRIVER: "pglite",
        DB_PGLITE_DIR: emptyDir,
        DB_AUTO_MIGRATE: "false",
        DB_AUTO_SEED: "false",
        DATABASE_URL: "",
      });
      expect(verify.code).not.toBe(0);
      expect(verify.output).toContain("schema verification: FAILED");
      expect(verify.output).toContain("users");
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  }, 180_000);

  it("never starts Next.js when the database is unreachable", async () => {
    // A refused port: the migration step cannot succeed, so the gate must stop
    // the chain before `next start` is spawned.
    const result = await runCommand("npm", ["start", "--", "-p", "3999"], {
      DB_DRIVER: "postgres",
      DATABASE_URL: "postgresql://user:password@127.0.0.1:1/codenova",
      DB_CONNECT_TIMEOUT_MS: "1500",
      DB_STARTUP_STEP_TIMEOUT_MS: "60000",
      PORT: "3999",
      NEXT_TELEMETRY_DISABLED: "1",
    });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("STARTUP ABORTED");
    expect(result.output).toContain("db:migrate");
    // The Next.js server banner/ready line must never appear.
    expect(result.output).not.toMatch(/Ready in|started server on|▲ Next\.js \d/);
  }, 180_000);
});

// Real cross-process serialisation needs a PostgreSQL server (CI service job).
// Locally the embedded engine is single-process, so this half is skipped and the
// in-process single-flight test above remains the guarantee under PGlite.
const externalDatabase = process.env.TEST_DATABASE_URL?.trim();
describe.skipIf(!externalDatabase)("multi-instance startup (PostgreSQL service)", () => {
  it("two concurrent `npm run db:migrate` processes both succeed via the advisory lock", async () => {
    const env = { DATABASE_URL: externalDatabase!, DB_DRIVER: "postgres", DB_AUTO_MIGRATE: "false" };
    const [first, second] = await Promise.all([
      runCommand("npm", ["run", "db:migrate"], env),
      runCommand("npm", ["run", "db:migrate"], env),
    ]);
    expect(first.code).toBe(0);
    expect(second.code).toBe(0);
    expect(`${first.output}${second.output}`).not.toMatch(/already exists|duplicate key/);

    const verify = await runCommand("npm", ["run", "db:verify"], env);
    expect(verify.code).toBe(0);
    expect(verify.output).toContain("schema verification: PASSED");
  }, 240_000);
});

describe("expected structure constants", () => {
  it("cover every table created by the committed migrations", async () => {
    // A dedicated fresh database: the previous suite deliberately breaks and
    // restores its schema, so reusing it here would test ordering, not the list.
    const constantsDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-constants-"));
    try {
      await closePg();
      usePgliteDir(constantsDir);
      await migratePgDatabase();

      const actual = (await tableNames()).filter(
        (name) => !name.startsWith("__") && name !== "spatial_ref_sys",
      );
      expect(actual.sort()).toEqual([...EXPECTED_TABLES].sort());
      expect(NOVAVERSE_TABLES).toHaveLength(14);
    } finally {
      await closePg();
      fs.rmSync(constantsDir, { recursive: true, force: true });
    }
  }, 120_000);
});
