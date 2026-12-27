// `npm run db:status` — read-only connectivity/migration report.
//
// Opens a connection and runs SELECTs only: it never migrates, never seeds and
// never writes. Unlike /api/health (public, minimal) this is a local diagnostic
// and prints the credential-free target, applied migration count and the number
// of seeded courses. Exits non-zero when the database is unreachable or the
// schema has not been migrated.
import { closePg, getPgTarget, probePgDb, resolveDbDriver } from "../src/db/pg";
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

  if (!probe.reachable) process.exitCode = 1;
  else if (!probe.schemaReady) {
    console.log("hint             : run `npm run db:migrate` (and `npm run db:seed` for course content)");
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
