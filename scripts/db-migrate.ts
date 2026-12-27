// `npm run db:migrate` — apply pending PostgreSQL migrations.
//
// Safe to run repeatedly: Drizzle records applied migrations in
// drizzle.__drizzle_migrations and skips them. It never seeds and never touches
// user data, and it refuses to run against the throwaway embedded engine unless
// DB_DRIVER=pglite was selected explicitly.
//
// .env is loaded without overriding variables that are already exported, so the
// hosting platform's DATABASE_URL always wins.
import { closePg, getPgTarget, migratePgDatabase } from "../src/db/pg";
import { assertWritableDriver, loadEnv } from "./lib/env";

async function main() {
  loadEnv();
  const driver = assertWritableDriver("apply migrations");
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
