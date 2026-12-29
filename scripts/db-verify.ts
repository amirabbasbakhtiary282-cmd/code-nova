// `npm run db:verify` — read-only schema verification.
//
// This is the gate `npm run start` uses (through scripts/prestart.ts). It runs
// SELECT / to_regclass only: no migration, no seed, no DDL, no data changes.
//
// Exit codes:
//   0  schema matches the committed migrations (all tables, indexes, FKs,
//      novaverse_profiles queryable, latest migration recorded)
//   1  database unreachable, migrations unreadable, or any expected structure
//      missing — the exact missing names are printed
//
// It deliberately does NOT consult DB_AUTO_MIGRATE: that flag only controls the
// request-time fallback inside the app. This script is an explicit operator
// command and must work even where auto-migration is disabled (which is the
// production default).
import { closePg, getPgDiagnosticDb, getPgTarget, resolveDbDriver } from "../src/db/pg";
import { formatSchemaReport, verifySchema } from "../src/db/schema-verify";
import { loadEnv } from "./lib/env";

async function main(): Promise<void> {
  loadEnv();
  const driver = resolveDbDriver();
  console.log(`[db:verify] driver=${driver} target=${getPgTarget().description}`);

  if (driver === "sqlite") {
    console.log("[db:verify] DB_DRIVER=sqlite — the legacy driver is not verified here; use /api/health.");
    return;
  }

  // getPgDiagnosticDb connects WITHOUT migrating or seeding on purpose.
  const db = await getPgDiagnosticDb();
  const result = await verifySchema(db);
  console.log(formatSchemaReport(result));

  if (!result.ok) {
    console.error(
      `[db:verify] FAILED — the database schema does not match the committed migrations. ` +
        `Missing/invalid: ${result.missing.join(", ")}. ` +
        "Run `npm run db:migrate` (the official Drizzle migrator) and retry; do not patch tables by hand.",
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `[db:verify] schema is ready: ${result.migration.applied}/${result.migration.expected} migrations ` +
      `(latest ${result.migration.latestExpectedTag}), ${result.tables.length} tables verified.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(
      "[db:verify] failed:",
      error instanceof Error ? error.message : error,
      "\n  Check DATABASE_URL, DB_SSL* and network access before deploying.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
