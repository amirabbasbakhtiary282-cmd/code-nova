// `npm run db:seed` — upsert the course/lesson/exercise catalog from
// src/content (the single source of truth) into PostgreSQL.
//
// Idempotent: rows are matched by their stable slugs, so user progress keyed by
// slug/course_id is never broken by a re-seed. Seeding is never triggered by a
// normal application request on a real server (DB_AUTO_SEED defaults to false
// there), so this is a deliberate deploy step.
//
// .env is loaded without overriding variables that are already exported.
import { closePg, getPgTarget, seedPgDatabase } from "../src/db/pg";
import { assertWritableDriver, loadEnv } from "./lib/env";

async function main() {
  loadEnv();
  const driver = assertWritableDriver("seed content");
  const target = getPgTarget();
  console.log(`[db:seed] driver=${driver} target=${target.description}`);

  if (driver === "sqlite") {
    console.log("[db:seed] DB_DRIVER=sqlite — the legacy driver seeds itself on first use; nothing to do.");
    return;
  }

  const counts = await seedPgDatabase();
  console.log(
    `[db:seed] upserted ${counts.courses} courses, ${counts.lessons} lessons, ${counts.exercises} exercises, ${counts.blogArticles} editorial blog articles`,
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
