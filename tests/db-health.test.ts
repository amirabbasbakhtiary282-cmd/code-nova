// Fixes 3 and 4 — the health probe is read-only, and a normal request must not
// trigger seeding.
//
// This file deliberately runs against a pristine in-memory embedded database
// with auto-migrate and auto-seed forced OFF: after probing, no table and no
// content row may exist. That is the whole point — /api/health is called every
// few seconds by the platform and must never write.
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { closePg, getPgDb, probePgDb } from "@/db/pg";
import { toPublicHealthReport } from "@/server/services/health";

// Applied before any database call (env is read lazily by src/db/pg.ts).
process.env.DB_DRIVER = "pglite";
process.env.DB_PGLITE_DIR = ":memory:";
process.env.DB_AUTO_MIGRATE = "false";
process.env.DB_AUTO_SEED = "false";

beforeAll(async () => {
  // Make sure this file starts from a connection-free state.
  await closePg();
});

async function tableExists(name: string): Promise<boolean> {
  const db = await getPgDb();
  const result = await db.execute<{ exists: boolean }>(sql`
    select exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = ${name}
    ) as exists
  `);
  const rows = (result as unknown as { rows?: Array<{ exists: boolean }> }).rows ?? [];
  return Boolean(rows[0]?.exists);
}

describe("read-only health probe", () => {
  it("reports a reachable database that is not migrated yet, without migrating it", async () => {
    const probe = await probePgDb();

    expect(probe.reachable).toBe(true);
    expect(probe.schemaReady).toBe(false);
    expect(probe.courses).toBeUndefined();
    expect(probe.error).toBeUndefined();

    // Nothing was created by the probe.
    expect(await tableExists("courses")).toBe(false);
    expect(await tableExists("users")).toBe(false);
  });

  it("keeps the public payload free of host, port, name and raw errors", async () => {
    const probe = await probePgDb();
    const report = toPublicHealthReport(probe, new Date("2026-12-27T00:00:00.000Z"));

    expect(Object.keys(report).sort()).toEqual(["checkedAt", "latencyMs", "ok", "reachable", "service"]);
    expect(report.service).toBe("codenova");
    expect(report.reachable).toBe(true);
    expect(report.ok).toBe(false); // reachable but schema missing
    expect(report.checkedAt).toBe("2026-12-27T00:00:00.000Z");

    const serialized = JSON.stringify(report);
    for (const forbidden of ["pglite", "postgres", "127.0.0.1", "data/pglite", "defaultdb", "localhost"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("reports ok only when the schema is applied", () => {
    const base = {
      driver: "postgres" as const,
      target: "postgresql://db.internal:5432/codenova",
      reachable: true,
      schemaReady: false,
      latencyMs: 3,
    };
    expect(toPublicHealthReport(base).ok).toBe(false);
    expect(toPublicHealthReport({ ...base, schemaReady: true }).ok).toBe(true);
    expect(toPublicHealthReport({ ...base, reachable: false, schemaReady: true }).ok).toBe(false);
  });
});
