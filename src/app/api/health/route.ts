// Operational health probe.
//
// Reports which database driver is active, where it points (credentials are
// never included), whether it answers a real query, the migration count and the
// number of seeded courses. 200 = healthy, 503 = unreachable/misconfigured, so
// Render/uptime monitors can act on it without parsing the body.
import { NextResponse } from "next/server";
import { checkDbHealth, resolveDbDriver, type DbHealthReport } from "@/db/pg";

export const dynamic = "force-dynamic";

async function checkLegacySqlite(): Promise<DbHealthReport> {
  const started = Date.now();
  const report: DbHealthReport = {
    driver: "sqlite",
    target: "sqlite (legacy driver)",
    reachable: false,
  };
  try {
    // Dynamic import: the native better-sqlite3 binding is only loaded when the
    // legacy driver is actually selected.
    const { getDb, getDbFile } = await import("@/db/client");
    const { courses } = await import("@/db/schema");
    const { count } = await import("drizzle-orm");
    const db = getDb();
    const row = db.select({ n: count() }).from(courses).get();
    report.target = `sqlite file ${getDbFile()}`;
    report.courses = row?.n ?? 0;
    report.reachable = true;
    report.latencyMs = Date.now() - started;
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
    report.latencyMs = Date.now() - started;
  }
  return report;
}

export async function GET() {
  let driver: ReturnType<typeof resolveDbDriver> | "unknown" = "unknown";
  let db: DbHealthReport;

  try {
    driver = resolveDbDriver();
    db = driver === "sqlite" ? await checkLegacySqlite() : await checkDbHealth();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    db = {
      driver: driver === "unknown" ? "postgres" : driver,
      target: "unresolved",
      reachable: false,
      error: message,
    };
  }

  const ok = db.reachable;
  if (!ok) console.error("[health] database check failed:", db.error);

  return NextResponse.json(
    { ok, service: "codenova", driver, db, checkedAt: new Date().toISOString() },
    { status: ok ? 200 : 503 },
  );
}
