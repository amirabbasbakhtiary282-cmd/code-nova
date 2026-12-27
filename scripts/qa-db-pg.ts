// `npm run qa:db:pg` — PostgreSQL schema QA without a server.
//
// Runs the real Drizzle PostgreSQL migrations and the real content seed against
// the embedded engine (PGlite), then asserts the invariants the SQLite QA script
// used to check: 10 courses / 82 lessons / 164 exercises, a stable course +
// lesson slug, idempotent re-seed, and user progress surviving that re-seed.
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { closePg, migratePgDatabase, seedPgDatabase } from "../src/db/pg";
import { getPgDb } from "../src/db/pg";
import * as schema from "../src/db/schema.pg";

process.env.DB_DRIVER = "pglite";
process.env.DB_PGLITE_DIR = ":memory:";

async function main() {
  await migratePgDatabase();
  const db = await getPgDb();

  const first = await seedPgDatabase();
  assert.equal(first.courses, 10, "the seed must insert all courses");
  assert.equal(first.lessons, 82, "the seed must insert all lessons");
  assert.equal(first.exercises, 164, "the seed must insert both exercises per lesson");

  const count = async (table: "courses" | "lessons" | "exercises" | "lesson_progress") => {
    const rows = await db.execute<{ count: number }>(sql.raw(`select count(*)::int as count from "${table}"`));
    const list = (rows as unknown as { rows?: Array<{ count: number }> }).rows ?? [];
    return Number(list[0]?.count ?? 0);
  };

  assert.equal(await count("courses"), 10);
  assert.equal(await count("lessons"), 82);
  assert.equal(await count("exercises"), 164);

  const [course] = await db.select().from(schema.courses).where(eq(schema.courses.slug, "js-intro"));
  assert.ok(course, "the stable JavaScript course slug must exist");
  const lessons = await db.select().from(schema.lessons).where(eq(schema.lessons.courseId, course.id));
  const lesson = lessons.find((item) => item.slug === "what-is-javascript");
  assert.ok(lesson, "the stable first JavaScript lesson slug must exist");

  const [user] = await db
    .insert(schema.users)
    .values({ name: "QA learner", email: "qa@example.invalid", passwordHash: "qa-only" })
    .returning();
  await db.insert(schema.lessonProgress).values({
    userId: user.id,
    lessonId: lesson.id,
    courseSlug: "js-intro",
    lessonSlug: "what-is-javascript",
  });

  // Re-seeding must update content in place, not delete progress or duplicate rows.
  await seedPgDatabase();
  assert.equal(await count("courses"), 10);
  assert.equal(await count("lessons"), 82);
  assert.equal(await count("exercises"), 164);
  assert.equal(await count("lesson_progress"), 1, "user progress must survive a repeated seed");

  const lessonsAfter = await db.select().from(schema.lessons).where(eq(schema.lessons.courseId, course.id));
  assert.equal(
    lessonsAfter.find((item) => item.slug === "what-is-javascript")?.id,
    lesson.id,
    "upsert must preserve the lesson row ID",
  );

  console.log(
    "PostgreSQL content QA passed: migrations apply, seed is idempotent, and a saved progress row survives re-seed.",
  );
}

main()
  .catch((error) => {
    console.error("[qa:db:pg] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePg();
  });
