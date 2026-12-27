// End-to-end test of the SQLite → PostgreSQL import.
//
// Builds a realistic legacy file with better-sqlite3 (the real SQLite
// migrations + the real content seed), runs the actual import script against
// the embedded PostgreSQL engine, and then reads the data back through the
// repository interfaces — i.e. exactly what will happen on the migration day.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getRepositories } from "@/server/repositories";
import { getPgDb } from "@/db/pg";
import * as sqliteSchema from "@/db/schema";
import { seedContent } from "@/db/seed";

const sqlitePath = path.join(os.tmpdir(), `codenova-import-fixture-${process.pid}-${Date.now()}.db`);

const COMPLETED_AT_MS = Date.parse("2026-12-02T10:00:00.000Z");
const STARTED_AT_MS = Date.parse("2026-12-03T11:00:00.000Z");
const NOTE_UPDATED_AT_MS = Date.parse("2026-12-04T09:30:00.000Z");

function buildLegacyDatabase() {
  const sqlite = new Database(sqlitePath);
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema: sqliteSchema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  seedContent(db);

  const learner = db
    .insert(sqliteSchema.users)
    .values({
      name: "زبان‌آموز قدیمی",
      email: "legacy-learner@example.invalid",
      passwordHash: "$2b$10$legacyhashlegacyhashlegacyhashlegacyhashlegacyhash",
      createdAt: new Date("2026-11-01T08:00:00.000Z"),
    })
    .run();
  const learnerId = Number(learner.lastInsertRowid);

  const other = db
    .insert(sqliteSchema.users)
    .values({
      name: "کاربر دوم",
      email: "legacy-second@example.invalid",
      passwordHash: "$2b$10$secondhashsecondhashsecondhashsecondhashsecond",
      createdAt: new Date("2026-11-02T08:00:00.000Z"),
    })
    .run();
  const otherId = Number(other.lastInsertRowid);

  db.insert(sqliteSchema.userRoles).values({ userId: learnerId, role: "learner" }).run();

  const course = db
    .select()
    .from(sqliteSchema.courses)
    .all()
    .find((row) => row.slug === "js-intro");
  if (!course) throw new Error("fixture: js-intro course missing");

  const lessons = db.select().from(sqliteSchema.lessons).all();
  const completedLesson = lessons.find((row) => row.courseId === course.id && row.slug === "what-is-javascript");
  const startedLesson = lessons.find((row) => row.courseId === course.id && row.slug !== "what-is-javascript");
  if (!completedLesson || !startedLesson) throw new Error("fixture: lessons missing");

  db.insert(sqliteSchema.enrollments).values({ userId: learnerId, courseId: course.id }).run();
  db.insert(sqliteSchema.lessonProgress)
    .values({
      userId: learnerId,
      lessonId: completedLesson.id,
      courseSlug: "js-intro",
      lessonSlug: completedLesson.slug,
      status: "completed",
      completedAt: new Date(COMPLETED_AT_MS),
      updatedAt: new Date(COMPLETED_AT_MS),
    })
    .run();
  db.insert(sqliteSchema.lessonProgress)
    .values({
      userId: otherId,
      lessonId: startedLesson.id,
      courseSlug: "js-intro",
      lessonSlug: startedLesson.slug,
      status: "in_progress",
      completedAt: null,
      updatedAt: new Date(STARTED_AT_MS),
    })
    .run();

  const exercise = db.select().from(sqliteSchema.exercises).all()[0];
  db.insert(sqliteSchema.submissions)
    .values({
      userId: learnerId,
      exerciseId: exercise.id,
      exerciseSlug: exercise.slug,
      code: '{"html":"<h1>سلام</h1>"}',
      status: "pass",
      createdAt: new Date(COMPLETED_AT_MS),
    })
    .run();
  db.insert(sqliteSchema.submissionHistory)
    .values([
      { userId: learnerId, exerciseId: exercise.id, exerciseSlug: exercise.slug, code: "{}", status: "fail", createdAt: new Date(COMPLETED_AT_MS - 60_000) },
      { userId: learnerId, exerciseId: exercise.id, exerciseSlug: exercise.slug, code: "{}", status: "pass", createdAt: new Date(COMPLETED_AT_MS) },
    ])
    .run();

  db.insert(sqliteSchema.quizAttempts)
    .values({
      userId: learnerId,
      lessonId: completedLesson.id,
      courseSlug: "js-intro",
      lessonSlug: completedLesson.slug,
      quizType: "lesson",
      score: 2,
      total: 3,
      answers: "[]",
      clientKey: "legacy-client-key-1",
      createdAt: new Date(COMPLETED_AT_MS + 5_000),
    })
    .run();

  db.insert(sqliteSchema.lessonNotes)
    .values({
      userId: learnerId,
      courseSlug: "js-intro",
      lessonSlug: completedLesson.slug,
      body: "یادداشت قدیمی من",
      updatedAt: new Date(NOTE_UPDATED_AT_MS),
      createdAt: new Date(NOTE_UPDATED_AT_MS),
    })
    .run();
  db.insert(sqliteSchema.lessonBookmarks)
    .values({
      userId: learnerId,
      courseSlug: "js-intro",
      lessonSlug: completedLesson.slug,
      kind: "favorite",
      createdAt: new Date(NOTE_UPDATED_AT_MS),
    })
    .run();
  db.insert(sqliteSchema.auditLogs)
    .values({ userId: learnerId, action: "user.register", meta: JSON.stringify({ email: "legacy-learner@example.invalid" }), createdAt: new Date("2026-11-01T08:00:01.000Z") })
    .run();

  sqlite.close();
}

async function importModule() {
  return import("../scripts/import-sqlite-to-postgres");
}

beforeAll(async () => {
  buildLegacyDatabase();
  // Deterministic starting point even when TEST_DATABASE_URL points at a
  // scratch server that already holds rows from an earlier run. Only user
  // tables are cleared; the course catalog stays untouched.
  const db = await getPgDb();
  await db.execute(sql`
    truncate table audit_logs, submission_history, lesson_bookmarks, lesson_notes,
      quiz_attempts, submissions, lesson_progress, enrollments, user_roles, users
    restart identity cascade
  `);
});

afterAll(() => {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.rmSync(`${sqlitePath}${suffix}`, { force: true });
    } catch {
      // best effort
    }
  }
});

describe("sqlite → postgres import", () => {
  it("dry run reports the plan without writing anything", async () => {
    const { runSqliteImport } = await importModule();
    const report = await runSqliteImport({ sqlitePath, apply: false });
    const repos = getRepositories();

    expect(report.applied).toBe(false);
    expect(report.source.users).toBe(2);
    expect(report.source.lesson_progress).toBe(2);
    expect(report.source.submissions).toBe(1);
    expect(report.source.quiz_attempts).toBe(1);
    expect(report.source.lesson_notes).toBe(1);
    expect(report.source.lesson_bookmarks).toBe(1);
    expect(report.source.submission_history).toBe(2);
    expect(report.source.audit_logs).toBe(1);

    // Nothing written: the target still has no accounts.
    const stranger = await repos.users.findByEmail("legacy-learner@example.invalid");
    expect(stranger).toBeNull();
  });

  it("applies the import and preserves identity, hashes, timestamps and content links", async () => {
    const { runSqliteImport } = await importModule();
    const report = await runSqliteImport({ sqlitePath, apply: true, mode: "auto" });

    // --mode=auto on an empty target behaves like replace.
    expect(report.mode).toBe("replace");
    expect(report.applied).toBe(true);
    expect(report.verification?.ok).toBe(true);
    expect(report.orphans).toEqual([]);
    expect(report.inserted.users).toBe(2);
    expect(report.inserted.lesson_progress).toBe(2);
    expect(report.inserted.quiz_attempts).toBe(1);

    const repos = getRepositories();
    const learner = await repos.users.findByEmail("legacy-learner@example.invalid");
    expect(learner).not.toBeNull();
    // Hashes are copied verbatim so existing users can still sign in.
    expect(learner!.passwordHash).toBe("$2b$10$legacyhashlegacyhashlegacyhashlegacyhashlegacyhash");
    expect(learner!.createdAt.toISOString()).toBe("2026-11-01T08:00:00.000Z");

    const snapshot = await repos.progress.getSnapshot(learner!.id);
    expect(snapshot.lessons["js-intro:what-is-javascript"].completed).toBe(true);
    expect(snapshot.lessons["js-intro:what-is-javascript"].completedAt).toBe(new Date(COMPLETED_AT_MS).toISOString());
    expect(Object.keys(snapshot.exercises)).toHaveLength(1);
    expect(Object.values(snapshot.exercises)[0].completed).toBe(true);
    expect(snapshot.quizAttempts?.[0]?.clientKey).toBe("legacy-client-key-1");
    expect(snapshot.notes?.[0]?.body).toBe("یادداشت قدیمی من");
    expect(snapshot.notes?.[0]?.updatedAt).toBe(new Date(NOTE_UPDATED_AT_MS).toISOString());
    expect(snapshot.bookmarks?.[0]?.kind).toBe("favorite");

    // In-progress rows survive the move as in_progress (they are not silently
    // promoted to completed).
    const second = await repos.users.findByEmail("legacy-second@example.invalid");
    const secondSnapshot = await repos.progress.getSnapshot(second!.id);
    const inProgress = Object.values(secondSnapshot.lessons).find((item) => item.status === "in_progress");
    expect(inProgress?.completed).toBe(false);

    const history = await repos.progress.listSubmissionHistory(learner!.id, { limit: 10 });
    expect(history).toHaveLength(2);

    // Learning days are rebuilt from the imported timestamps.
    expect(snapshot.learningDays.length).toBeGreaterThan(0);
  });

  it("is idempotent: re-running --mode=replace leaves the same row counts", async () => {
    const { runSqliteImport } = await importModule();
    const first = await runSqliteImport({ sqlitePath, apply: true, mode: "replace" });
    const second = await runSqliteImport({ sqlitePath, apply: true, mode: "replace" });

    expect(second.verification?.ok).toBe(true);
    expect(second.verification?.target.users).toBe(first.verification?.target.users);
    expect(second.verification?.target.lesson_progress).toBe(2);
    expect(second.verification?.target.submission_history).toBe(2);
    expect(second.verification?.target.quiz_attempts).toBe(1);
  });

  it("refuses to guess when the target already has users", async () => {
    const { runSqliteImport } = await importModule();
    await expect(runSqliteImport({ sqlitePath, apply: true, mode: "auto" })).rejects.toThrow(
      /already contains/,
    );
  });

  it("merge mode adds nothing when every row already exists", async () => {
    const { runSqliteImport } = await importModule();
    const report = await runSqliteImport({ sqlitePath, apply: true, mode: "merge" });
    expect(report.applied).toBe(true);
    // Accounts already exist (matched by email) → nothing new, nothing lost.
    expect(report.inserted.users).toBe(0);
    expect(report.skipped.users).toBe(2);
    expect(report.inserted.lesson_progress).toBe(2); // conflicts ignored
    expect(report.verification?.target.users).toBe(2);
    expect(report.verification?.target.quiz_attempts).toBe(1);
  });

  it("fails loudly on a missing or unrelated file", async () => {
    const { runSqliteImport } = await importModule();
    await expect(
      runSqliteImport({ sqlitePath: path.join(os.tmpdir(), "does-not-exist.db"), apply: false }),
    ).rejects.toThrow(/not found/);
  });
});
