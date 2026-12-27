// Operational health probe — READ ONLY.
//
// 200 = database reachable AND schema migrated, 503 otherwise. It never
// migrates, never seeds and never writes: a health check must be safe to call
// every two seconds forever. The public body only carries ok/reachable; host,
// port, database name and raw driver errors stay in the server log and in
// `npm run db:status` (local diagnostics).
import path from "node:path";
import { NextResponse } from "next/server";
import { probePgDb, resolveDbDriver, type DbDriver, type DbProbe } from "@/db/pg";
import { toPublicHealthReport } from "@/server/services/health";

export const dynamic = "force-dynamic";

/** Legacy SQLite driver: opened read-only, so health cannot create or migrate. */
async function probeLegacySqlite(): Promise<DbProbe> {
  const started = Date.now();
  const file = process.env.DB_FILE ?? path.join(process.cwd(), "data", "codenova.db");
  const probe: DbProbe = {
    driver: "sqlite",
    target: `sqlite file ${file}`,
    reachable: false,
    schemaReady: false,
    latencyMs: 0,
  };

  try {
    const { default: Database } = await import("better-sqlite3");
    const handle = new Database(file, { readonly: true, fileMustExist: true });
    try {
      const row = handle
        .prepare("select count(*) as count from sqlite_master where type = 'table' and name = 'courses'")
        .get() as { count: number } | undefined;
      handle.prepare("select 1").get();
      probe.reachable = true;
      probe.schemaReady = Number(row?.count ?? 0) > 0;
    } finally {
      handle.close();
    }
  } catch (error) {
    probe.error = error instanceof Error ? error.message : String(error);
  }

  probe.latencyMs = Date.now() - started;
  return probe;
}

export async function GET() {
  let driver: DbDriver | undefined;
  let probe: DbProbe;

  try {
    driver = resolveDbDriver();
    probe = driver === "sqlite" ? await probeLegacySqlite() : await probePgDb();
  } catch (error) {
    probe = {
      driver: driver ?? "postgres",
      target: "unresolved",
      reachable: false,
      schemaReady: false,
      latencyMs: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  const report = toPublicHealthReport(probe);
  if (!report.ok) {
    // Diagnostic details stay in the server log — never in the HTTP response.
    console.error("[health] database check failed", {
      driver: probe.driver,
      target: probe.target,
      reachable: probe.reachable,
      schemaReady: probe.schemaReady,
      error: probe.error,
    });
  }

  return NextResponse.json(report, {
    status: report.ok ? 200 : 503,
    headers: { "cache-control": "no-store" },
  });
}
