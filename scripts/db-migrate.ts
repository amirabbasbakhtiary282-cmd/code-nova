// `npm run db:migrate` — apply pending PostgreSQL migrations.
//
// Safe to run repeatedly: Drizzle records applied migrations in
// drizzle.__drizzle_migrations and skips them. Use this as the Render
// "pre-deploy command"; it never seeds and never touches user data.
import { closePg, getPgTarget, migratePgDatabase, resolveDbDriver } from "../src/db/pg";

async function main() {
  const driver = resolveDbDriver();
  const target = getPgTarget();
  console.log(`[db:migrate] driver=${driver} target=${target.description}`);

  if (driver === "sqlite") {
    console.log("[db:migrate] DB_DRIVER=sqlite — the legacy driver migrates itself; nothing to do.");
    return;
  }

  await migratePgDatabase();
  console.log("[db:migrate] all pending migrations applied (drizzle-pg/)");
}

main()
  .catch((error) => {
    console.error("[db:migrate] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
