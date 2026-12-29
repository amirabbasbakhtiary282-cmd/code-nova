// `npm run db:status` — read-only connectivity + schema report.
//
// Opens a connection and runs SELECTs only: it never migrates, never seeds and
// never writes. Unlike /api/health (public, minimal) this is a local diagnostic:
// it prints the credential-free target, applied migration count, seeded course
// count and then the SAME structural verification the production startup gate
// uses (`verifySchema`), so an operator can see exactly which table/index is
// missing instead of learning about it from a 42P01 at runtime.
//
// Exits non-zero when the database is unreachable OR any expected structure is
// missing (pending migration, missing table, missing index/constraint).
import { closePg, getPgDiagnosticDb, getPgTarget, probePgDb, resolveDbDriver } from "../src/db/pg";
import { formatSchemaReport, verifySchema } from "../src/db/schema-verify";
import { loadEnv } from "./lib/env";

async function main() {
  loadEnv();
  const driver = resolveDbDriver();

  if (driver === "sqlite") {
    console.log("driver           : sqlite (legacy)");
    console.log(`target           : ${getPgTarget().description}`);
    console.log("note             : the legacy driver is not probed here; use /api/health.");
    return;
  }

  const probe = await probePgDb();
  console.log(`driver           : ${probe.driver}`);
  console.log(`target           : ${probe.target}`);
  console.log(`reachable        : ${probe.reachable ? "yes" : "no"}`);
  console.log(`schema migrated  : ${probe.schemaReady ? "yes" : "no"}`);
  console.log(`latency          : ${probe.latencyMs} ms`);
  if (probe.migrationsApplied !== undefined) console.log(`migrations       : ${probe.migrationsApplied}`);
  if (probe.courses !== undefined) console.log(`courses seeded   : ${probe.courses}`);
  if (probe.error) console.log(`error            : ${probe.error}`);

  if (!probe.reachable) {
    process.exitCode = 1;
    return;
  }

  // Structural verification (read-only). This is what turns "the app threw
  // relation does not exist" into a named, actionable list before deploying.
  const db = await getPgDiagnosticDb();
  const verification = await verifySchema(db);
  console.log("");
  console.log(formatSchemaReport(verification).replace(/^/gm, "  ").trimStart());

  if (!verification.ok) {
    console.log("hint             : run `npm run db:migrate` (and `npm run db:seed` for course content)");
    process.exitCode = 1;
    return;
  }
  if (!probe.schemaReady) {
    // verifySchema passed but the lightweight probe disagreed — surface it
    // rather than reporting success twice with contradictory details.
    console.log("hint             : schema verification passed but the connectivity probe reports an unmigrated schema");
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error("[db:status] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
