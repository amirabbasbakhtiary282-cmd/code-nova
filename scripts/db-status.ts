// `npm run db:status` — one-shot connectivity/migration report.
//
// Prints the active driver, a credential-free target description, round-trip
// latency, applied migration count and the number of seeded courses. Exits
// non-zero when the database is unreachable, so it can gate a deploy.
import { checkDbHealth, closePg, getPgTarget, resolveDbDriver } from "../src/db/pg";

async function main() {
  const driver = resolveDbDriver();
  if (driver === "sqlite") {
    const target = getPgTarget();
    console.log(`driver : sqlite (legacy)`);
    console.log(`target : ${target.description}`);
    return;
  }

  const health = await checkDbHealth();
  console.log(`driver           : ${health.driver}`);
  console.log(`target           : ${health.target}`);
  console.log(`reachable        : ${health.reachable ? "yes" : "no"}`);
  if (health.latencyMs !== undefined) console.log(`latency          : ${health.latencyMs} ms`);
  if (health.migrationsApplied !== undefined) console.log(`migrations       : ${health.migrationsApplied}`);
  if (health.courses !== undefined) console.log(`courses seeded   : ${health.courses}`);
  if (health.error) console.log(`error            : ${health.error}`);
  if (!health.reachable) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("[db:status] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
