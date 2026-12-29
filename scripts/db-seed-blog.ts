// `npm run db:seed:blog` — upserts ONLY the Nova Blog editorial articles
// (and the seeded newsroom author identity) into PostgreSQL.
//
// This is the narrow, production-safe sibling of `npm run db:seed`: it never
// touches courses, lessons, exercises, user progress or accounts. Articles
// are matched by their stable slugs, so re-running never duplicates rows and
// never changes an existing article's moderation status or counters.
//
// .env is loaded without overriding variables that are already exported, and
// the write refuses the implicit embedded engine (see scripts/lib/env.ts).
import { closePg, getPgTarget, seedPgBlogDatabase } from "../src/db/pg";
import { assertWritableDriver, loadEnv } from "./lib/env";

async function main() {
  loadEnv();
  const driver = assertWritableDriver("seed blog editorial posts");
  const target = getPgTarget();
  console.log(`[db:seed:blog] driver=${driver} target=${target.description}`);

  if (driver === "sqlite") {
    console.log("[db:seed:blog] DB_DRIVER=sqlite — the legacy driver seeds itself on first use; nothing to do.");
    return;
  }

  const counts = await seedPgBlogDatabase();
  console.log(
    `[db:seed:blog] upserted ${counts.blogArticles} editorial blog articles; ` +
      `published editorial posts in database: ${counts.publishedEditorial}`,
  );
}

main()
  .catch((error) => {
    console.error("[db:seed:blog] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
