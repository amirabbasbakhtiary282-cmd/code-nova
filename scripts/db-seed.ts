// `npm run db:seed` — upsert the course/lesson/exercise catalog from
// src/content (the single source of truth) into PostgreSQL.
//
// Idempotent: rows are matched by their stable slugs, so user progress keyed
// by slug/course_id is never broken by a re-seed.
import { closePg, getPgTarget, resolveDbDriver, seedPgDatabase } from "../src/db/pg";

async function main() {
  const driver = resolveDbDriver();
  const target = getPgTarget();
  console.log(`[db:seed] driver=${driver} target=${target.description}`);

  if (driver === "sqlite") {
    console.log("[db:seed] DB_DRIVER=sqlite — the legacy driver seeds itself on first use; nothing to do.");
    return;
  }

  const counts = await seedPgDatabase();
  console.log(
    `[db:seed] upserted ${counts.courses} courses, ${counts.lessons} lessons, ${counts.exercises} exercises`,
  );
}

main()
  .catch((error) => {
    console.error("[db:seed] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
