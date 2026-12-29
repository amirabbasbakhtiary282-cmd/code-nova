// LEGACY SQLite implementation of the repository interfaces.
//
// Since the PostgreSQL migration this driver is no longer the app default: it
// is kept for (a) rollback if a deployment must fall back to the old data
// file, and (b) verifying the one-off SQLite → PostgreSQL import against the
// original semantics. It is still fully functional — set DB_DRIVER=sqlite.
//
// better-sqlite3 is synchronous; methods keep the async contract so the
// PostgreSQL implementation can be swapped in without touching callers.
import { randomUUID } from "node:crypto";
import { and, count, countDistinct, desc, eq, gte, inArray, like, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { localDayISO } from "@/lib/dates";
import { QUIZ_PASS_PERCENT } from "@/features/quiz/grading";
import { normalizeRoles } from "@/server/authz/permissions";
import type {
  BookmarkKind,
  LessonBookmarkRecord,
  LessonNoteRecord,
  QuizAnswerResult,
  QuizAttemptRecord,
  QuizType,
} from "@/types";
import type {
  AdminOverviewStats,
  AdminReportsSnapshot,
  AdminContentRepository,
  AdminCourseRepository,
  AdminRepository,
  AdminUserRepository,
  AppRepositories,
  AuditLogPage,
  AuditRepository,
  DailyCount,
  MergedQuizAttemptDTO,
  NewQuizAttempt,
  PersonalRepository,
  ProgressRepository,
  ProgressSnapshotDTO,
  QuizRepository,
  RoleRepository,
  SettingsRepository,
  SubmissionHistoryRecord,
  UserRecord,
  UserRepository,
} from "./types";

import { RepositoryNotFoundError, RepositoryUnsupportedError } from "./errors";
import { createUnsupportedNovaVerseRepository } from "./unsupported-novaverse";
import { createSqliteBlogRepository } from "./sqlite-blog";
import { createSqliteLearningRepository, createSqliteSearchRepository } from "./sqlite-learning";
import { createSqliteCertificateRepository, createSqliteProjectRepository } from "./sqlite-projects";

export { RepositoryNotFoundError, isRepositoryNotFoundError } from "./errors";

const MAX_SNAPSHOT_QUIZ_ATTEMPTS = 2000;
const MAX_SNAPSHOT_NOTES = 500;
const MAX_SNAPSHOT_BOOKMARKS = 500;


const adminContentRepo: AdminContentRepository = {
  async listLessons() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async getLesson() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async createLessonDraft() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async updateLesson() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async setLessonStatus() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async listExercises() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async getExercise() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async createExerciseDraft() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async updateExercise() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async setExerciseStatus() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async listRevisions() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async restoreRevision() {
    throw new RepositoryUnsupportedError("admin content management requires DB_DRIVER=postgres or pglite");
  },
  async getPublicLesson() {
    throw new RepositoryUnsupportedError("public content studio projections require DB_DRIVER=postgres or pglite");
  },
  async listPublicLessons() {
    throw new RepositoryUnsupportedError("public content studio projections require DB_DRIVER=postgres or pglite");
  },
  async listPublicExerciseItems() {
    throw new RepositoryUnsupportedError("public content studio projections require DB_DRIVER=postgres or pglite");
  },
};

const usersRepo: UserRepository = {
  async createUser(input) {
    const db = getDb();
    const result = db
      .insert(schema.users)
      .values({
        name: input.name,
        email: input.email,
        username: input.username?.trim().toLowerCase() || null,
        passwordHash: input.passwordHash,
      })
      .run();
    const id = Number(result.lastInsertRowid);
    db.insert(schema.userRoles).values({ userId: id, role: "learner" }).run();
    const row = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
    if (!row) throw new RepositoryNotFoundError("user vanished after insert");
    return toUserRecord(row);
  },

  async findByEmail(email) {
    const row = getDb()
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()))
      .get();
    return row ? toUserRecord(row) : null;
  },

  async findById(id) {
    const row = getDb().select().from(schema.users).where(eq(schema.users.id, id)).get();
    return row ? toUserRecord(row) : null;
  },

  async findByUsername(username) {
    const normalized = username.trim().toLowerCase();
    if (!normalized) return null;
    const row = getDb()
      .select()
      .from(schema.users)
      .where(eq(schema.users.username, normalized))
      .get();
    return row ? toUserRecord(row) : null;
  },

  async setUsername(userId, username) {
    const normalized = username.trim().toLowerCase();
    if (!normalized || !Number.isInteger(userId) || userId <= 0) return false;
    const owner = await usersRepo.findByUsername(normalized);
    if (owner && owner.id !== userId) return false;
    const db = getDb();
    db.update(schema.users).set({ username: normalized }).where(eq(schema.users.id, userId)).run();
    return true;
  },

  async updatePasswordHash(userId, passwordHash) {
    getDb()
      .update(schema.users)
      .set({ passwordHash })
      .where(eq(schema.users.id, userId))
      .run();
  },
};

/**
 * This driver is kept only for rollback/import, so admin user management is not
 * offered here. Failing loudly keeps the panel honest instead of silently
 * pretending a change was applied.
 */
/**
 * Legacy driver is intentionally not extended for the course module: admin
 * course writes fail loudly (same contract as admin user management). Reads
 * are covered by the file-content catalog fallback used by the public site.
 */
const adminCoursesRepo: AdminCourseRepository = {
  async listCourses() {
    throw new RepositoryUnsupportedError("admin course management requires DB_DRIVER=postgres or pglite");
  },
  async getCourse() {
    throw new RepositoryUnsupportedError("admin course management requires DB_DRIVER=postgres or pglite");
  },
  async listPublishedCatalog() {
    throw new RepositoryUnsupportedError("catalog projection requires DB_DRIVER=postgres or pglite");
  },
  async setPublished() {
    throw new RepositoryUnsupportedError("admin course management requires DB_DRIVER=postgres or pglite");
  },
  async move() {
    throw new RepositoryUnsupportedError("admin course management requires DB_DRIVER=postgres or pglite");
  },
  async createDraft() {
    throw new RepositoryUnsupportedError("admin course management requires DB_DRIVER=postgres or pglite");
  },
};

const adminUsersRepo: AdminUserRepository = {
  async listUsers() {
    throw new RepositoryUnsupportedError("admin user management requires DB_DRIVER=postgres or pglite");
  },
  async getUser() {
    throw new RepositoryUnsupportedError("admin user management requires DB_DRIVER=postgres or pglite");
  },
  async grantOrRevokeRole() {
    throw new RepositoryUnsupportedError("admin user management requires DB_DRIVER=postgres or pglite");
  },
  async setAccountDisabled() {
    throw new RepositoryUnsupportedError("admin user management requires DB_DRIVER=postgres or pglite");
  },
};

function toUserRecord(row: schema.UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.username ?? null,
    passwordHash: row.passwordHash,
    disabledAt: row.disabledAt ?? null,
    createdAt: row.createdAt,
  };
}

function toIso(date: Date | null | undefined): string | undefined {
  if (!date) return undefined;
  const ms = date.getTime();
  return Number.isFinite(ms) ? date.toISOString() : undefined;
}

function parseAnswers(raw: string | null | undefined): QuizAnswerResult[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuizAnswerResult[]) : [];
  } catch {
    return [];
  }
}

function toAttemptRecord(row: schema.QuizAttemptRow): QuizAttemptRecord {
  const total = row.total > 0 ? row.total : 1;
  const percent = Math.round((row.score / total) * 100);
  return {
    id: row.id,
    quizType: (row.quizType === "course" ? "course" : "lesson") as QuizType,
    courseSlug: row.courseSlug,
    ...(row.lessonSlug ? { lessonSlug: row.lessonSlug } : {}),
    score: row.score,
    total: row.total,
    percent,
    passed: percent >= QUIZ_PASS_PERCENT,
    createdAt: row.createdAt.toISOString(),
    answers: parseAnswers(row.answers),
  };
}

function findLessonIdBySlug(db: ReturnType<typeof getDb>, courseSlug: string, lessonSlug: string): { lessonId: number } | null {
  const course = db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug)).get();
  if (!course) return null;
  const lesson = db
    .select()
    .from(schema.lessons)
    .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)))
    .get();
  return lesson ? { lessonId: lesson.id } : null;
}

const progressRepo: ProgressRepository = {
  async getSnapshot(userId) {
    const db = getDb();
    const lessonRows = db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, userId)).all();
    const submissionRows = db.select().from(schema.submissions).where(eq(schema.submissions.userId, userId)).all();
    const attemptRows = db
      .select()
      .from(schema.quizAttempts)
      .where(eq(schema.quizAttempts.userId, userId))
      .orderBy(desc(schema.quizAttempts.createdAt), desc(schema.quizAttempts.id))
      .all();
    const noteRows = db.select().from(schema.lessonNotes).where(eq(schema.lessonNotes.userId, userId)).all();
    const bookmarkRows = db.select().from(schema.lessonBookmarks).where(eq(schema.lessonBookmarks.userId, userId)).all();

    const snapshot: ProgressSnapshotDTO = { lessons: {}, exercises: {}, learningDays: [] };
    const days = new Set<string>();

    for (const row of lessonRows) {
      const completed = row.status === "completed";
      const updatedAt = toIso(row.updatedAt) ?? toIso(row.completedAt) ?? new Date().toISOString();
      snapshot.lessons[`${row.courseSlug}:${row.lessonSlug}`] = {
        courseSlug: row.courseSlug,
        lessonSlug: row.lessonSlug,
        completed,
        status: completed ? "completed" : "in_progress",
        ...(completed && row.completedAt ? { completedAt: row.completedAt.toISOString() } : {}),
        updatedAt,
      };
      if (completed && row.completedAt) days.add(localDayISO(row.completedAt));
    }

    for (const row of submissionRows) {
      if (row.status !== "pass") continue;
      snapshot.exercises[row.exerciseSlug] = {
        exerciseSlug: row.exerciseSlug,
        completed: true,
        completedAt: row.createdAt.toISOString(),
      };
      days.add(localDayISO(row.createdAt));
    }

    for (const row of attemptRows) {
      days.add(localDayISO(row.createdAt));
    }

    snapshot.learningDays = Array.from(days).sort();
    // Keep clientKey on the wire so a logout/login round-trip stays idempotent.
    snapshot.quizAttempts = attemptRows.map((row) => ({
      ...toAttemptRecord(row),
      ...(row.clientKey ? { clientKey: row.clientKey } : {}),
    }));
    snapshot.notes = noteRows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      body: row.body,
      updatedAt: row.updatedAt.toISOString(),
    }));
    snapshot.bookmarks = bookmarkRows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      kind: (row.kind === "favorite" ? "favorite" : "bookmark") as BookmarkKind,
      createdAt: row.createdAt.toISOString(),
    }));
    return snapshot;
  },

  async markLessonStarted(userId, courseSlug, lessonSlug, startedAt) {
    const db = getDb();
    const course = db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug)).get();
    if (!course) throw new RepositoryNotFoundError(`course not found: ${courseSlug}`);
    const lesson = db
      .select()
      .from(schema.lessons)
      .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)))
      .get();
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    const startedAtDate = startedAt === undefined ? new Date() : new Date(startedAt);
    if (!Number.isFinite(startedAtDate.getTime())) {
      throw new Error("Invalid lesson start timestamp");
    }

    // Auto-enroll on first activity in a course (idempotent).
    db.insert(schema.enrollments)
      .values({ userId, courseId: course.id })
      .onConflictDoNothing()
      .run();

    db.insert(schema.lessonProgress)
      .values({ userId, lessonId: lesson.id, courseSlug, lessonSlug, status: "in_progress", updatedAt: startedAtDate })
      .onConflictDoUpdate({
        target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
        // Never downgrade a completed lesson back to in_progress.
        set: {
          updatedAt: sql`MAX(${schema.lessonProgress.updatedAt}, excluded.updated_at)`,
        },
      })
      .run();
  },

  async markLessonComplete(userId, courseSlug, lessonSlug, completedAt) {
    const db = getDb();
    const course = db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug)).get();
    if (!course) throw new RepositoryNotFoundError(`course not found: ${courseSlug}`);
    const lesson = db
      .select()
      .from(schema.lessons)
      .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)))
      .get();
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    // Auto-enroll on first progress in a course (idempotent).
    db.insert(schema.enrollments)
      .values({ userId, courseId: course.id })
      .onConflictDoNothing()
      .run();

    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid lesson completion timestamp");
    }

    db.insert(schema.lessonProgress)
      .values({
        userId,
        lessonId: lesson.id,
        courseSlug,
        lessonSlug,
        status: "completed",
        ...(completedAtDate ? { completedAt: completedAtDate } : { completedAt: new Date() }),
        updatedAt: completedAtDate ?? new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
        set: {
          status: "completed",
          completedAt: sql`COALESCE(MIN(${schema.lessonProgress.completedAt}, excluded.completed_at), excluded.completed_at)`,
          updatedAt: sql`MAX(${schema.lessonProgress.updatedAt}, excluded.updated_at)`,
        },
      })
      .run();
  },

  async markExerciseComplete(userId, exerciseSlug, code, completedAt) {
    const db = getDb();
    const exercise = db.select().from(schema.exercises).where(eq(schema.exercises.slug, exerciseSlug)).get();
    if (!exercise) throw new RepositoryNotFoundError(`exercise not found: ${exerciseSlug}`);

    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid exercise completion timestamp");
    }

    db.insert(schema.submissions)
      .values({
        userId,
        exerciseId: exercise.id,
        exerciseSlug,
        status: "pass",
        ...(code === undefined ? {} : { code }),
        ...(completedAtDate ? { createdAt: completedAtDate } : {}),
      })
      .onConflictDoUpdate({
        target: [schema.submissions.userId, schema.submissions.exerciseId],
        set: {
          status: "pass",
          ...(code === undefined ? {} : { code }),
          createdAt: sql`MIN(${schema.submissions.createdAt}, excluded.created_at)`,
        },
      })
      .run();
  },

  async recordSubmission(userId, input) {
    const db = getDb();
    const exercise = db.select().from(schema.exercises).where(eq(schema.exercises.slug, input.exerciseSlug)).get();
    db.insert(schema.submissionHistory)
      .values({
        userId,
        exerciseId: exercise?.id ?? null,
        exerciseSlug: input.exerciseSlug,
        code: input.code,
        status: input.status,
      })
      .run();
  },

  async listSubmissionHistory(userId, filter) {
    const db = getDb();
    const limit = Math.min(Math.max(filter?.limit ?? 10, 1), 50);
    const rows = db
      .select()
      .from(schema.submissionHistory)
      .where(
        filter?.exerciseSlug
          ? and(eq(schema.submissionHistory.userId, userId), eq(schema.submissionHistory.exerciseSlug, filter.exerciseSlug))
          : eq(schema.submissionHistory.userId, userId),
      )
      .orderBy(desc(schema.submissionHistory.createdAt), desc(schema.submissionHistory.id))
      .limit(limit)
      .all();
    return rows.map((row) => ({
      id: row.id,
      exerciseSlug: row.exerciseSlug,
      code: row.code,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })) satisfies SubmissionHistoryRecord[];
  },

  async mergeSnapshot(userId, snapshot) {
    // Lessons — completed wins over in_progress; earliest completion kept.
    for (const item of Object.values(snapshot.lessons ?? {})) {
      try {
        if (item.completed) {
          await this.markLessonComplete(userId, item.courseSlug, item.lessonSlug, item.completedAt);
        } else if (item.status === "in_progress") {
          await this.markLessonStarted(userId, item.courseSlug, item.lessonSlug, item.updatedAt);
        }
      } catch (error) {
        // Stale/unknown slugs from an older content version are skipped, not fatal.
        if (!(error instanceof RepositoryNotFoundError)) throw error;
      }
    }
    // Exercises — idempotent by (user, exercise) upsert; earliest completion kept.
    for (const item of Object.values(snapshot.exercises ?? {})) {
      try {
        await this.markExerciseComplete(userId, item.exerciseSlug, undefined, item.completedAt);
      } catch (error) {
        if (!(error instanceof RepositoryNotFoundError)) throw error;
      }
    }
    // Quiz attempts — re-graded against the authoritative bank before storing,
    // so client-claimed scores can never inflate XP or achievements.
    const { gradeSubmissionAgainstBank } = await import("@/server/services/quiz-service");
    for (const attempt of (snapshot.quizAttempts ?? []).slice(0, MAX_SNAPSHOT_QUIZ_ATTEMPTS)) {
      const graded = gradeSubmissionAgainstBank({
        quizType: attempt.quizType,
        courseSlug: attempt.courseSlug,
        lessonSlug: attempt.lessonSlug,
        answers: attempt.answers,
      });
      if (!graded) continue;
      if (!attempt.clientKey) {
        // Same no-key dedupe as the PostgreSQL driver: match the fingerprint
        // the client unions on, or every login-time merge duplicates rows.
        const createdAtDate = new Date(attempt.createdAt);
        if (Number.isFinite(createdAtDate.getTime())) {
          const conditions = [
            eq(schema.quizAttempts.userId, userId),
            eq(schema.quizAttempts.quizType, attempt.quizType),
            eq(schema.quizAttempts.courseSlug, attempt.courseSlug),
            attempt.lessonSlug
              ? eq(schema.quizAttempts.lessonSlug, attempt.lessonSlug)
              : sql`${schema.quizAttempts.lessonSlug} IS NULL`,
            eq(schema.quizAttempts.score, graded.result.score),
            eq(schema.quizAttempts.total, graded.result.total),
            eq(schema.quizAttempts.createdAt, createdAtDate),
          ];
          const existing = getDb()
            .select({ id: schema.quizAttempts.id })
            .from(schema.quizAttempts)
            .where(and(...conditions))
            .get();
          if (existing) continue;
        }
      }
      const lessonId =
        attempt.quizType === "lesson" && attempt.lessonSlug
          ? (findLessonIdBySlug(getDb(), attempt.courseSlug, attempt.lessonSlug)?.lessonId ?? null)
          : null;
      await quizRepo.recordAttempt(userId, {
        quizType: attempt.quizType,
        courseSlug: attempt.courseSlug,
        lessonSlug: attempt.lessonSlug,
        lessonId,
        score: graded.result.score,
        total: graded.result.total,
        answers: graded.result.answers,
        clientKey: attempt.clientKey,
        createdAt: attempt.createdAt,
      });
    }
    // Notes — last-writer-wins by updatedAt.
    const personal = personalRepo;
    for (const note of (snapshot.notes ?? []).slice(0, MAX_SNAPSHOT_NOTES)) {
      if (!note.body.trim()) continue;
      await personal.saveNote(userId, {
        courseSlug: note.courseSlug,
        lessonSlug: note.lessonSlug,
        body: note.body,
        updatedAt: note.updatedAt,
      });
    }
    // Bookmarks — union, duplicates ignored.
    for (const bookmark of (snapshot.bookmarks ?? []).slice(0, MAX_SNAPSHOT_BOOKMARKS)) {
      const db = getDb();
      db.insert(schema.lessonBookmarks)
        .values({
          userId,
          courseSlug: bookmark.courseSlug,
          lessonSlug: bookmark.lessonSlug,
          kind: bookmark.kind === "favorite" ? "favorite" : "bookmark",
          ...(bookmark.createdAt && Number.isFinite(new Date(bookmark.createdAt).getTime())
            ? { createdAt: new Date(bookmark.createdAt) }
            : {}),
        })
        .onConflictDoNothing()
        .run();
    }
    // NOTE: client-provided learningDays are intentionally NOT trusted. The
    // authoritative days are derived from stored timestamps (see getSnapshot),
    // which keeps streaks and day-based achievements honest.
    return this.getSnapshot(userId);
  },
};

const quizRepo: QuizRepository = {
  async recordAttempt(userId, attempt: NewQuizAttempt): Promise<QuizAttemptRecord> {
    const db = getDb();
    const createdAtDate = attempt.createdAt === undefined ? new Date() : new Date(attempt.createdAt);
    if (!Number.isFinite(createdAtDate.getTime())) {
      throw new Error("Invalid quiz attempt timestamp");
    }

    let lessonId = attempt.lessonId ?? null;
    if (lessonId === null && attempt.quizType === "lesson" && attempt.lessonSlug) {
      lessonId = findLessonIdBySlug(db, attempt.courseSlug, attempt.lessonSlug)?.lessonId ?? null;
    }

    const values = {
      userId,
      lessonId,
      courseSlug: attempt.courseSlug,
      lessonSlug: attempt.lessonSlug ?? null,
      quizType: attempt.quizType === "course" ? "course" : "lesson",
      score: Math.max(0, Math.trunc(attempt.score)),
      total: Math.max(1, Math.trunc(attempt.total)),
      answers: JSON.stringify(attempt.answers ?? []),
      clientKey: attempt.clientKey ?? null,
      createdAt: createdAtDate,
    };

    if (values.clientKey) {
      // Idempotent replay (guest merge / double-submit): keep the first write.
      // The fallback read MUST be scoped by userId as well: the key is
      // client-generated and two accounts can legitimately present the same
      // key (shared guest store, offline devices). An unscoped read returned
      // the *other* user's attempt record. Mirrors the PostgreSQL driver.
      db.insert(schema.quizAttempts)
        .values(values)
        .onConflictDoNothing({
          target: [schema.quizAttempts.userId, schema.quizAttempts.clientKey],
        })
        .run();
      const existing = db
        .select()
        .from(schema.quizAttempts)
        .where(
          and(
            eq(schema.quizAttempts.userId, userId),
            eq(schema.quizAttempts.clientKey, values.clientKey),
          ),
        )
        .get();
      if (!existing) throw new RepositoryNotFoundError("quiz attempt vanished after idempotent insert");
      return toAttemptRecord(existing);
    }

    const result = db.insert(schema.quizAttempts).values(values).run();
    const id = Number(result.lastInsertRowid);
    const row = db.select().from(schema.quizAttempts).where(eq(schema.quizAttempts.id, id)).get();
    if (!row) throw new RepositoryNotFoundError("quiz attempt vanished after insert");
    return toAttemptRecord(row);
  },

  async listAttempts(userId, filter) {
    const db = getDb();
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const conditions = [eq(schema.quizAttempts.userId, userId)];
    if (filter?.quizType) conditions.push(eq(schema.quizAttempts.quizType, filter.quizType));
    if (filter?.courseSlug) conditions.push(eq(schema.quizAttempts.courseSlug, filter.courseSlug));
    if (filter?.lessonSlug) conditions.push(eq(schema.quizAttempts.lessonSlug, filter.lessonSlug));
    const rows = db
      .select()
      .from(schema.quizAttempts)
      .where(and(...conditions))
      .orderBy(desc(schema.quizAttempts.createdAt), desc(schema.quizAttempts.id))
      .limit(limit)
      .all();
    return rows.map(toAttemptRecord);
  },
};

const noteColumns = {
  courseSlug: schema.lessonNotes.courseSlug,
  lessonSlug: schema.lessonNotes.lessonSlug,
  body: schema.lessonNotes.body,
  updatedAt: schema.lessonNotes.updatedAt,
} as const;

function toNoteRecord(row: Pick<schema.LessonNoteRow, "courseSlug" | "lessonSlug" | "body" | "updatedAt">): LessonNoteRecord {
  return { courseSlug: row.courseSlug, lessonSlug: row.lessonSlug, body: row.body, updatedAt: row.updatedAt.toISOString() };
}

const personalRepo: PersonalRepository = {
  async listNotes(userId) {
    const rows = getDb()
      .select(noteColumns)
      .from(schema.lessonNotes)
      .where(eq(schema.lessonNotes.userId, userId))
      .orderBy(desc(schema.lessonNotes.updatedAt))
      .all();
    return rows.map(toNoteRecord);
  },

  async saveNote(userId, input) {
    const db = getDb();
    const body = input.body.slice(0, 5000);
    const updatedAtDate = input.updatedAt === undefined ? new Date() : new Date(input.updatedAt);
    if (!Number.isFinite(updatedAtDate.getTime())) {
      throw new Error("Invalid note timestamp");
    }

    const existing = db
      .select()
      .from(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, input.courseSlug),
          eq(schema.lessonNotes.lessonSlug, input.lessonSlug),
        ),
      )
      .get();

    // Merge semantics: never overwrite a newer note with an older snapshot.
    if (existing && existing.updatedAt.getTime() >= updatedAtDate.getTime()) {
      return toNoteRecord(existing);
    }

    if (existing) {
      // No awaits between the check above and this write, and better-sqlite3
      // is synchronous — the check-then-update cannot interleave in-process
      // the way the async PostgreSQL driver could (see postgres.ts).
      db.update(schema.lessonNotes)
        .set({ body, updatedAt: updatedAtDate })
        .where(eq(schema.lessonNotes.id, existing.id))
        .run();
    } else {
      db.insert(schema.lessonNotes)
        .values({ userId, courseSlug: input.courseSlug, lessonSlug: input.lessonSlug, body, updatedAt: updatedAtDate })
        .onConflictDoUpdate({
          target: [schema.lessonNotes.userId, schema.lessonNotes.courseSlug, schema.lessonNotes.lessonSlug],
          set: { body, updatedAt: updatedAtDate },
        })
        .run();
    }
    const row = db
      .select()
      .from(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, input.courseSlug),
          eq(schema.lessonNotes.lessonSlug, input.lessonSlug),
        ),
      )
      .get();
    if (!row) throw new RepositoryNotFoundError("note vanished after upsert");
    return toNoteRecord(row);
  },

  async deleteNote(userId, courseSlug, lessonSlug) {
    getDb()
      .delete(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, courseSlug),
          eq(schema.lessonNotes.lessonSlug, lessonSlug),
        ),
      )
      .run();
  },

  async listBookmarks(userId, kind) {
    const db = getDb();
    const rows = db
      .select()
      .from(schema.lessonBookmarks)
      .where(kind ? and(eq(schema.lessonBookmarks.userId, userId), eq(schema.lessonBookmarks.kind, kind)) : eq(schema.lessonBookmarks.userId, userId))
      .orderBy(desc(schema.lessonBookmarks.createdAt))
      .all();
    return rows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      kind: (row.kind === "favorite" ? "favorite" : "bookmark") as BookmarkKind,
      createdAt: row.createdAt.toISOString(),
    })) satisfies LessonBookmarkRecord[];
  },

  async toggleBookmark(userId, courseSlug, lessonSlug, kind) {
    const db = getDb();
    const existing = db
      .select()
      .from(schema.lessonBookmarks)
      .where(
        and(
          eq(schema.lessonBookmarks.userId, userId),
          eq(schema.lessonBookmarks.courseSlug, courseSlug),
          eq(schema.lessonBookmarks.lessonSlug, lessonSlug),
          eq(schema.lessonBookmarks.kind, kind),
        ),
      )
      .get();
    if (existing) {
      db.delete(schema.lessonBookmarks).where(eq(schema.lessonBookmarks.id, existing.id)).run();
      return { active: false };
    }
    db.insert(schema.lessonBookmarks)
      .values({ userId, courseSlug, lessonSlug, kind })
      .onConflictDoNothing()
      .run();
    return { active: true };
  },
};

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function bucketize(rows: Array<{ day: Date | null }>): DailyCount[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.day) continue;
    const key = dayKey(row.day);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([day, value]) => ({ day, count: value })).sort((a, b) => a.day.localeCompare(b.day));
}

const REPORTS_WINDOW_DAYS = 14;

const auditRepo: AuditRepository = {
  async log(userId, action, meta) {
    getDb()
      .insert(schema.auditLogs)
      .values({ userId, action, meta: meta ? JSON.stringify(meta) : null })
      .run();
  },

  async list({ actionPrefix, page, perPage }): Promise<AuditLogPage> {
    const db = getDb();
    const offset = (page - 1) * perPage;
    const safePrefix = actionPrefix?.replace(/[%_\\]/g, "") ?? undefined;
    const where = safePrefix ? like(schema.auditLogs.action, `${safePrefix}%`) : undefined;
    const base = db
      .select({
        id: schema.auditLogs.id,
        userId: schema.auditLogs.userId,
        actorName: schema.users.name,
        action: schema.auditLogs.action,
        meta: schema.auditLogs.meta,
        createdAt: schema.auditLogs.createdAt,
      })
      .from(schema.auditLogs)
      .leftJoin(schema.users, eq(schema.auditLogs.userId, schema.users.id));
    const rows = (where ? base.where(where) : base)
      .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id))
      .limit(perPage)
      .offset(offset)
      .all();
    const countBase = db.select({ value: count() }).from(schema.auditLogs);
    const totalRow = (where ? countBase.where(where) : countBase).get();
    const total = toCount(totalRow?.value);
    return {
      items: rows.map((row) => {
        let meta: Record<string, unknown> | null = null;
        if (row.meta) {
          try {
            const parsed: unknown = JSON.parse(row.meta);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              meta = parsed as Record<string, unknown>;
            }
          } catch {
            meta = null;
          }
        }
        return { id: row.id, actorId: row.userId ?? null, actorName: row.actorName ?? null, action: row.action, meta, createdAt: row.createdAt };
      }),
      total,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
    };
  },
};

const rolesRepo: RoleRepository = {
  async listRolesForUser(userId) {
    // Same contract as the PostgreSQL driver: invalid ids have no roles.
    if (!Number.isInteger(userId) || userId <= 0) return [];
    const rows = getDb()
      .select({ role: schema.userRoles.role })
      .from(schema.userRoles)
      .where(eq(schema.userRoles.userId, userId))
      // Same deterministic contract as the PostgreSQL driver.
      .orderBy(schema.userRoles.role)
      .all();
    return normalizeRoles(rows.map((row) => row.role));
  },

  async grantRole(userId, role) {
    if (!Number.isInteger(userId) || userId <= 0 || !role.trim()) return;
    getDb()
      .insert(schema.userRoles)
      .values({ userId, role: role.trim() })
      .onConflictDoNothing()
      .run();
  },
};

/** Drizzle `count()` is typed as number, but coerce defensively anyway. */
function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const adminRepo: AdminRepository = {
  async getOverviewStats(): Promise<AdminOverviewStats> {
    // better-sqlite3 is synchronous, so the counts run sequentially here —
    // same values as the PostgreSQL driver, same contract.
    const db = getDb();
    const now = Date.now();
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const since30d = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const users = toCount(db.select({ value: count() }).from(schema.users).get()?.value);
    const admins = toCount(db.select({ value: count() }).from(schema.userRoles).where(eq(schema.userRoles.role, "admin")).get()?.value);
    const mentors = toCount(db.select({ value: count() }).from(schema.userRoles).where(eq(schema.userRoles.role, "mentor")).get()?.value);
    const courses = toCount(db.select({ value: count() }).from(schema.courses).get()?.value);
    const publishedCourses = toCount(db.select({ value: count() }).from(schema.courses).where(eq(schema.courses.published, true)).get()?.value);
    const lessons = toCount(db.select({ value: count() }).from(schema.lessons).get()?.value);
    const exercises = toCount(db.select({ value: count() }).from(schema.exercises).get()?.value);
    const enrollments = toCount(db.select({ value: count() }).from(schema.enrollments).get()?.value);
    const completedLessons = toCount(db.select({ value: count() }).from(schema.lessonProgress).where(eq(schema.lessonProgress.status, "completed")).get()?.value);
    const inProgressLessons = toCount(db.select({ value: count() }).from(schema.lessonProgress).where(eq(schema.lessonProgress.status, "in_progress")).get()?.value);
    const activeLearners = toCount(db.select({ value: countDistinct(schema.lessonProgress.userId) }).from(schema.lessonProgress).get()?.value);
    const quizAttempts = toCount(db.select({ value: count() }).from(schema.quizAttempts).get()?.value);
    const passedQuizAttempts = toCount(
      db
        .select({ value: count() })
        .from(schema.quizAttempts)
        .where(sql`${schema.quizAttempts.score} * 100 >= ${schema.quizAttempts.total} * ${QUIZ_PASS_PERCENT}`)
        .get()?.value,
    );
    const submissions = toCount(db.select({ value: count() }).from(schema.submissions).get()?.value);
    const submissionHistory = toCount(db.select({ value: count() }).from(schema.submissionHistory).get()?.value);
    const notes = toCount(db.select({ value: count() }).from(schema.lessonNotes).get()?.value);
    const bookmarks = toCount(db.select({ value: count() }).from(schema.lessonBookmarks).get()?.value);
    const auditLogs = toCount(db.select({ value: count() }).from(schema.auditLogs).get()?.value);
    const newUsers7d = toCount(db.select({ value: count() }).from(schema.users).where(gte(schema.users.createdAt, since7d)).get()?.value);
    const newUsers30d = toCount(db.select({ value: count() }).from(schema.users).where(gte(schema.users.createdAt, since30d)).get()?.value);

    return {
      users,
      admins,
      mentors,
      courses,
      publishedCourses,
      lessons,
      exercises,
      enrollments,
      completedLessons,
      inProgressLessons,
      activeLearners,
      quizAttempts,
      passedQuizAttempts,
      submissions,
      submissionHistory,
      notes,
      bookmarks,
      auditLogs,
      newUsers7d,
      newUsers30d,
    };
  },

  async getReportsSnapshot(): Promise<AdminReportsSnapshot> {
    const db = getDb();
    const since = new Date(Date.now() - (REPORTS_WINDOW_DAYS - 1) * 24 * 60 * 60 * 1000);
    const userRows = db.select({ day: schema.users.createdAt }).from(schema.users).where(gte(schema.users.createdAt, since)).all();
    const enrollmentRows = db.select({ day: schema.enrollments.enrolledAt }).from(schema.enrollments).where(gte(schema.enrollments.enrolledAt, since)).all();
    const completionRows = db
      .select({ day: schema.lessonProgress.completedAt })
      .from(schema.lessonProgress)
      .where(and(eq(schema.lessonProgress.status, "completed"), gte(schema.lessonProgress.completedAt, since)))
      .all();
    const topCourses = db
      .select({ slug: schema.courses.slug, title: schema.courses.title, enrollments: count() })
      .from(schema.enrollments)
      .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
      .groupBy(schema.courses.id)
      .orderBy(desc(count()))
      .limit(5)
      .all();
    return {
      users: bucketize(userRows),
      enrollments: bucketize(enrollmentRows),
      completions: bucketize(completionRows),
      topCourses: topCourses.map((row) => ({ slug: row.slug, title: row.title, enrollments: toCount(row.enrollments) })),
    };
  },
};

const settingsRepo: SettingsRepository = {
  async listAll() {
    const rows = getDb().select().from(schema.siteSettings).all();
    return rows.map((row) => ({ key: row.key, value: row.value, updatedBy: row.updatedBy ?? null, updatedAt: row.updatedAt }));
  },

  async applyChanges(actorId, entries) {
    if (entries.length === 0) return { changedKeys: [] };
    const db = getDb();
    return db.transaction((tx) => {
      const keys = entries.map((entry) => entry.key);
      const current = tx.select().from(schema.siteSettings).where(inArray(schema.siteSettings.key, keys)).all();
      const currentByKey = new Map(current.map((row) => [row.key, row.value]));
      const changed = entries.filter((entry) => currentByKey.get(entry.key) !== entry.value);
      if (changed.length === 0) {
        // A no-op is not a write: nothing is upserted, no audit row is written.
        return { changedKeys: [] };
      }
      for (const entry of changed) {
        tx.insert(schema.siteSettings)
          .values({ id: randomUUID(), key: entry.key, value: entry.value, updatedBy: actorId, updatedAt: new Date() })
          .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value: entry.value, updatedBy: actorId, updatedAt: new Date() } })
          .run();
      }
      tx.insert(schema.auditLogs)
        .values({ userId: actorId, action: "admin.settings.update", meta: JSON.stringify({ keys: changed.map((entry) => entry.key) }) })
        .run();
      return { changedKeys: changed.map((entry) => entry.key) };
    });
  },
};

export function createSqliteRepositories(): AppRepositories {
  return {
    users: usersRepo,
    progress: progressRepo,
    quiz: quizRepo,
    personal: personalRepo,
    audit: auditRepo,
    roles: rolesRepo,
    admin: adminRepo,
    adminUsers: adminUsersRepo,
    adminCourses: adminCoursesRepo,
    adminContent: adminContentRepo,
    settings: settingsRepo,
    blog: createSqliteBlogRepository(),
    learning: createSqliteLearningRepository(),
    search: createSqliteSearchRepository(),
    novaverse: createUnsupportedNovaVerseRepository(),
    projects: createSqliteProjectRepository(),
    certificates: createSqliteCertificateRepository(),
  };
}
