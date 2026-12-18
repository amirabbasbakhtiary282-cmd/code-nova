import assert from "node:assert/strict";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "../src/db/schema";
import { seedContent } from "../src/db/seed";

const sqlite = new Database(":memory:");
sqlite.pragma("foreign_keys = ON");

try {
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
  seedContent(db);

  const count = (table: "courses" | "lessons" | "exercises" | "lesson_progress") => {
    const result = sqlite.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
    return result.count;
  };

  assert.equal(count("courses"), 10, "the seed must insert all courses");
  assert.equal(count("lessons"), 82, "the seed must insert all lessons");
  assert.equal(count("exercises"), 164, "the seed must insert both exercises per lesson");

  const course = db.select().from(schema.courses).where(eq(schema.courses.slug, "js-intro")).get();
  assert.ok(course, "the stable JavaScript course slug must exist");
  const lesson = db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.courseId, course.id))
    .all()
    .find((item) => item.slug === "what-is-javascript");
  assert.ok(lesson, "the stable first JavaScript lesson slug must exist");

  const user = db
    .insert(schema.users)
    .values({ name: "QA learner", email: "qa@example.invalid", passwordHash: "qa-only" })
    .run();
  db.insert(schema.lessonProgress)
    .values({
      userId: Number(user.lastInsertRowid),
      lessonId: lesson.id,
      courseSlug: "js-intro",
      lessonSlug: "what-is-javascript",
    })
    .run();
  const stableLessonId = lesson.id;

  // Re-seeding must update content in place, not delete progress or duplicate rows.
  seedContent(db);
  assert.equal(count("courses"), 10);
  assert.equal(count("lessons"), 82);
  assert.equal(count("exercises"), 164);
  assert.equal(count("lesson_progress"), 1, "user progress must survive a repeated seed");
  const lessonAfterReseed = db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.courseId, course.id))
    .all()
    .find((item) => item.slug === "what-is-javascript");
  assert.equal(lessonAfterReseed?.id, stableLessonId, "upsert must preserve the lesson row ID");

  console.log("DB content QA passed: migrations apply, seed is idempotent, and a saved progress row survives re-seed.");
} finally {
  sqlite.close();
}
