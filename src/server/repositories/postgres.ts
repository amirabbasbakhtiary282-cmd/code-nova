// PostgreSQL implementation of the repository interfaces — the app default.
//
// A straight port of ./sqlite.ts with only the dialect differences applied:
//   - every query is awaited (node-postgres / PGlite are async),
//   - `lastInsertRowid` → `INSERT … RETURNING`,
//   - SQLite scalar MAX(a,b) / MIN(a,b) → GREATEST / LEAST (identical results
//     for the non-null timestamps used here, with COALESCE kept where the
//     SQLite version relied on NULL propagation).
//
// Semantics that MUST NOT change (they are covered by tests/repositories.test.ts):
//   * earliest completion wins, a completed lesson never downgrades,
//   * guest→account merges are idempotent and re-graded server-side,
//   * notes are last-writer-wins by updatedAt,
//   * every query is scoped by userId.
import { and, count, countDistinct, desc, eq, gte, inArray, like, sql } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import type { AppPgDatabase } from "@/db/pg-types";
import * as schema from "@/db/schema.pg";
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
import { RepositoryNotFoundError } from "./errors";
import { createPgAdminUserRepository } from "./postgres-admin-users";
import { createPgAdminCourseRepository } from "./postgres-content";
import { createPgAdminContentRepository } from "./postgres-content-admin";
import { createPgBlogRepository } from "./postgres-blog";
import { createPgLearningRepository } from "./postgres-learning";
import { createPgCertificateRepository, createPgProjectRepository } from "./postgres-projects";
import { createPgNovaVerseRepository } from "./postgres-novaverse";
import { createPgSearchRepository } from "./postgres-search";
import type {
  AdminOverviewStats,
  AdminReportsSnapshot,
  AdminRepository,
  AppRepositories,
  AuditLogPage,
  AuditRepository,
  DailyCount,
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
import { ADMIN_GUARD_LOCK } from "./admin-guard-lock";

const MAX_SNAPSHOT_QUIZ_ATTEMPTS = 2000;
const MAX_SNAPSHOT_NOTES = 500;
const MAX_SNAPSHOT_BOOKMARKS = 500;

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

async function findLessonIdBySlug(
  db: AppPgDatabase,
  courseSlug: string,
  lessonSlug: string,
): Promise<{ lessonId: number } | null> {
  const [course] = await db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug));
  if (!course) return null;
  const [lesson] = await db
    .select()
    .from(schema.lessons)
    .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)));
  return lesson ? { lessonId: lesson.id } : null;
}

const usersRepo: UserRepository = {
  async createUser(input) {
    const db = await getPgDb();
    // User + default role are written atomically: a half-created account must
    // never be able to log in.
    const row = await db.transaction(async (tx) => {
      const txDb = tx as unknown as AppPgDatabase;
      const [created] = await txDb
        .insert(schema.users)
        .values({
          name: input.name,
          email: input.email,
          username: input.username?.trim().toLowerCase() || null,
          passwordHash: input.passwordHash,
        })
        .returning();
      if (!created) throw new RepositoryNotFoundError("user vanished after insert");
      await txDb.insert(schema.userRoles).values({ userId: created.id, role: "learner" });
      return created;
    });
    return toUserRecord(row);
  },

  async findByEmail(email) {
    const db = await getPgDb();
    const [row] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()));
    return row ? toUserRecord(row) : null;
  },

  async findById(id) {
    const db = await getPgDb();
    const [row] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    return row ? toUserRecord(row) : null;
  },

  async findByUsername(username) {
    const normalized = username.trim().toLowerCase();
    if (!normalized) return null;
    const db = await getPgDb();
    const [row] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.username, normalized));
    return row ? toUserRecord(row) : null;
  },

  async setUsername(userId, username) {
    const normalized = username.trim().toLowerCase();
    if (!normalized || !Number.isInteger(userId) || userId <= 0) return false;
    const owner = await usersRepo.findByUsername(normalized);
    if (owner && owner.id !== userId) return false;
    const db = await getPgDb();
    const [updated] = await db
      .update(schema.users)
      .set({ username: normalized })
      .where(eq(schema.users.id, userId))
      .returning({ id: schema.users.id });
    return Boolean(updated);
  },

  async updatePasswordHash(userId, passwordHash) {
    const db = await getPgDb();
    await db
      .update(schema.users)
      .set({ passwordHash })
      .where(eq(schema.users.id, userId));
  },
};

const progressRepo: ProgressRepository = {
  async getSnapshot(userId) {
    const db = await getPgDb();
    const lessonRows = await db
      .select()
      .from(schema.lessonProgress)
      .where(eq(schema.lessonProgress.userId, userId));
    const submissionRows = await db
      .select()
      .from(schema.submissions)
      .where(eq(schema.submissions.userId, userId));
    const attemptRows = await db
      .select()
      .from(schema.quizAttempts)
      .where(eq(schema.quizAttempts.userId, userId))
      .orderBy(desc(schema.quizAttempts.createdAt), desc(schema.quizAttempts.id));
    const noteRows = await db.select().from(schema.lessonNotes).where(eq(schema.lessonNotes.userId, userId));
    const bookmarkRows = await db
      .select()
      .from(schema.lessonBookmarks)
      .where(eq(schema.lessonBookmarks.userId, userId));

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
    const db = await getPgDb();
    const [course] = await db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug));
    if (!course) throw new RepositoryNotFoundError(`course not found: ${courseSlug}`);
    const [lesson] = await db
      .select()
      .from(schema.lessons)
      .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)));
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    const startedAtDate = startedAt === undefined ? new Date() : new Date(startedAt);
    if (!Number.isFinite(startedAtDate.getTime())) {
      throw new Error("Invalid lesson start timestamp");
    }

    // Auto-enroll on first activity in a course (idempotent).
    await db.insert(schema.enrollments).values({ userId, courseId: course.id }).onConflictDoNothing();

    await db
      .insert(schema.lessonProgress)
      .values({ userId, lessonId: lesson.id, courseSlug, lessonSlug, status: "in_progress", updatedAt: startedAtDate })
      .onConflictDoUpdate({
        target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
        // Never downgrade a completed lesson back to in_progress, and never
        // move its last-activity timestamp backwards.
        set: {
          updatedAt: sql`GREATEST(${schema.lessonProgress.updatedAt}, excluded.updated_at)`,
        },
      });
  },

  async markLessonComplete(userId, courseSlug, lessonSlug, completedAt) {
    const db = await getPgDb();
    const [course] = await db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug));
    if (!course) throw new RepositoryNotFoundError(`course not found: ${courseSlug}`);
    const [lesson] = await db
      .select()
      .from(schema.lessons)
      .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)));
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    // Auto-enroll on first progress in a course (idempotent).
    await db.insert(schema.enrollments).values({ userId, courseId: course.id }).onConflictDoNothing();

    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid lesson completion timestamp");
    }

    await db
      .insert(schema.lessonProgress)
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
          // Earliest completion wins; LEAST ignores NULLs, so the first real
          // completion is kept exactly like the SQLite MIN/COALESCE pair.
          completedAt: sql`COALESCE(LEAST(${schema.lessonProgress.completedAt}, excluded.completed_at), excluded.completed_at)`,
          // Last-activity never moves backwards either: merging an older
          // guest snapshot after newer activity must not rewind it.
          updatedAt: sql`GREATEST(${schema.lessonProgress.updatedAt}, excluded.updated_at)`,
        },
      });
  },

  async markExerciseComplete(userId, exerciseSlug, code, completedAt) {
    const db = await getPgDb();
    const [exercise] = await db.select().from(schema.exercises).where(eq(schema.exercises.slug, exerciseSlug));
    if (!exercise) throw new RepositoryNotFoundError(`exercise not found: ${exerciseSlug}`);

    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid exercise completion timestamp");
    }

    await db
      .insert(schema.submissions)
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
          createdAt: sql`LEAST(${schema.submissions.createdAt}, excluded.created_at)`,
        },
      });
  },

  async recordSubmission(userId, input) {
    const db = await getPgDb();
    const [exercise] = await db
      .select()
      .from(schema.exercises)
      .where(eq(schema.exercises.slug, input.exerciseSlug));
    await db.insert(schema.submissionHistory).values({
      userId,
      exerciseId: exercise?.id ?? null,
      exerciseSlug: input.exerciseSlug,
      code: input.code,
      status: input.status,
    });
  },

  async listSubmissionHistory(userId, filter) {
    const db = await getPgDb();
    const limit = Math.min(Math.max(filter?.limit ?? 10, 1), 50);
    const rows = await db
      .select()
      .from(schema.submissionHistory)
      .where(
        filter?.exerciseSlug
          ? and(
              eq(schema.submissionHistory.userId, userId),
              eq(schema.submissionHistory.exerciseSlug, filter.exerciseSlug),
            )
          : eq(schema.submissionHistory.userId, userId),
      )
      .orderBy(desc(schema.submissionHistory.createdAt), desc(schema.submissionHistory.id))
      .limit(limit);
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
        // Legacy/guest attempts may carry no idempotency key. Without this
        // check every login-time merge (ProgressSync pushes the whole local
        // snapshot) would insert the same attempt again, growing the table
        // without bound. Match on the same fingerprint the client uses to
        // union attempts locally: quiz identity + timestamp + re-graded score.
        const createdAtDate = new Date(attempt.createdAt);
        if (Number.isFinite(createdAtDate.getTime())) {
          const db = await getPgDb();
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
          const [existing] = await db
            .select({ id: schema.quizAttempts.id })
            .from(schema.quizAttempts)
            .where(and(...conditions))
            .limit(1);
          if (existing) continue;
        }
      }
      const lessonId =
        attempt.quizType === "lesson" && attempt.lessonSlug
          ? ((await findLessonIdBySlug(await getPgDb(), attempt.courseSlug, attempt.lessonSlug))?.lessonId ?? null)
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
      const db = await getPgDb();
      await db
        .insert(schema.lessonBookmarks)
        .values({
          userId,
          courseSlug: bookmark.courseSlug,
          lessonSlug: bookmark.lessonSlug,
          kind: bookmark.kind === "favorite" ? "favorite" : "bookmark",
          ...(bookmark.createdAt && Number.isFinite(new Date(bookmark.createdAt).getTime())
            ? { createdAt: new Date(bookmark.createdAt) }
            : {}),
        })
        .onConflictDoNothing();
    }
    // NOTE: client-provided learningDays are intentionally NOT trusted. The
    // authoritative days are derived from stored timestamps (see getSnapshot),
    // which keeps streaks and day-based achievements honest.
    return this.getSnapshot(userId);
  },
};

const quizRepo: QuizRepository = {
  async recordAttempt(userId, attempt: NewQuizAttempt): Promise<QuizAttemptRecord> {
    const db = await getPgDb();
    const createdAtDate = attempt.createdAt === undefined ? new Date() : new Date(attempt.createdAt);
    if (!Number.isFinite(createdAtDate.getTime())) {
      throw new Error("Invalid quiz attempt timestamp");
    }

    let lessonId = attempt.lessonId ?? null;
    if (lessonId === null && attempt.quizType === "lesson" && attempt.lessonSlug) {
      lessonId = (await findLessonIdBySlug(db, attempt.courseSlug, attempt.lessonSlug))?.lessonId ?? null;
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
      const clientKey = values.clientKey;
      // Idempotent replay (guest merge / double-submit): keep the first write.
      // The conflict target is the per-user unique index, and the fallback read
      // is scoped by userId, so two accounts may share a client-generated key
      // and one account can never resolve (or see) another account's attempt.
      await db
        .insert(schema.quizAttempts)
        .values(values)
        .onConflictDoNothing({
          target: [schema.quizAttempts.userId, schema.quizAttempts.clientKey],
        });
      const [existing] = await db
        .select()
        .from(schema.quizAttempts)
        .where(
          and(eq(schema.quizAttempts.userId, userId), eq(schema.quizAttempts.clientKey, clientKey)),
        );
      if (!existing) throw new RepositoryNotFoundError("quiz attempt vanished after idempotent insert");
      return toAttemptRecord(existing);
    }

    const [row] = await db.insert(schema.quizAttempts).values(values).returning();
    if (!row) throw new RepositoryNotFoundError("quiz attempt vanished after insert");
    return toAttemptRecord(row);
  },

  async listAttempts(userId, filter) {
    const db = await getPgDb();
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const conditions = [eq(schema.quizAttempts.userId, userId)];
    if (filter?.quizType) conditions.push(eq(schema.quizAttempts.quizType, filter.quizType));
    if (filter?.courseSlug) conditions.push(eq(schema.quizAttempts.courseSlug, filter.courseSlug));
    if (filter?.lessonSlug) conditions.push(eq(schema.quizAttempts.lessonSlug, filter.lessonSlug));
    const rows = await db
      .select()
      .from(schema.quizAttempts)
      .where(and(...conditions))
      .orderBy(desc(schema.quizAttempts.createdAt), desc(schema.quizAttempts.id))
      .limit(limit);
    return rows.map(toAttemptRecord);
  },
};

const noteColumns = {
  courseSlug: schema.lessonNotes.courseSlug,
  lessonSlug: schema.lessonNotes.lessonSlug,
  body: schema.lessonNotes.body,
  updatedAt: schema.lessonNotes.updatedAt,
} as const;

function toNoteRecord(
  row: Pick<schema.LessonNoteRow, "courseSlug" | "lessonSlug" | "body" | "updatedAt">,
): LessonNoteRecord {
  return {
    courseSlug: row.courseSlug,
    lessonSlug: row.lessonSlug,
    body: row.body,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const personalRepo: PersonalRepository = {
  async listNotes(userId) {
    const db = await getPgDb();
    const rows = await db
      .select(noteColumns)
      .from(schema.lessonNotes)
      .where(eq(schema.lessonNotes.userId, userId))
      .orderBy(desc(schema.lessonNotes.updatedAt));
    return rows.map(toNoteRecord);
  },

  async saveNote(userId, input) {
    const db = await getPgDb();
    const body = input.body.slice(0, 5000);
    const updatedAtDate = input.updatedAt === undefined ? new Date() : new Date(input.updatedAt);
    if (!Number.isFinite(updatedAtDate.getTime())) {
      throw new Error("Invalid note timestamp");
    }

    const [existing] = await db
      .select()
      .from(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, input.courseSlug),
          eq(schema.lessonNotes.lessonSlug, input.lessonSlug),
        ),
      );

    // Merge semantics: never overwrite a newer note with an older snapshot.
    if (existing && existing.updatedAt.getTime() >= updatedAtDate.getTime()) {
      return toNoteRecord(existing);
    }

    await db
      .insert(schema.lessonNotes)
      .values({
        userId,
        courseSlug: input.courseSlug,
        lessonSlug: input.lessonSlug,
        body,
        updatedAt: updatedAtDate,
      })
        .onConflictDoUpdate({
        target: [
          schema.lessonNotes.userId,
          schema.lessonNotes.courseSlug,
          schema.lessonNotes.lessonSlug,
        ],
        // The existing-row check above is only a fast path; the upsert itself
        // must be race-safe. Two concurrent saves (e.g. two tabs) could both
        // pass the check, and an unconditional SET would let the older write
        // clobber the newer one. Decide row-wise in SQL instead.
        set: {
          body: sql`CASE WHEN ${schema.lessonNotes.updatedAt} > excluded.updated_at THEN ${schema.lessonNotes.body} ELSE excluded.body END`,
          updatedAt: sql`GREATEST(${schema.lessonNotes.updatedAt}, excluded.updated_at)`,
        },
      });

    const [row] = await db
      .select()
      .from(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, input.courseSlug),
          eq(schema.lessonNotes.lessonSlug, input.lessonSlug),
        ),
      );
    if (!row) throw new RepositoryNotFoundError("note vanished after upsert");
    return toNoteRecord(row);
  },

  async deleteNote(userId, courseSlug, lessonSlug) {
    const db = await getPgDb();
    await db
      .delete(schema.lessonNotes)
      .where(
        and(
          eq(schema.lessonNotes.userId, userId),
          eq(schema.lessonNotes.courseSlug, courseSlug),
          eq(schema.lessonNotes.lessonSlug, lessonSlug),
        ),
      );
  },

  async listBookmarks(userId, kind) {
    const db = await getPgDb();
    const rows = await db
      .select()
      .from(schema.lessonBookmarks)
      .where(
        kind
          ? and(eq(schema.lessonBookmarks.userId, userId), eq(schema.lessonBookmarks.kind, kind))
          : eq(schema.lessonBookmarks.userId, userId),
      )
      .orderBy(desc(schema.lessonBookmarks.createdAt));
    return rows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      kind: (row.kind === "favorite" ? "favorite" : "bookmark") as BookmarkKind,
      createdAt: row.createdAt.toISOString(),
    })) satisfies LessonBookmarkRecord[];
  },

  async toggleBookmark(userId, courseSlug, lessonSlug, kind) {
    const db = await getPgDb();
    const lockKey = `codenova:bookmark:${userId}:${courseSlug}:${lessonSlug}:${kind}`;
    // Select-then-flip is a check-then-act race: two rapid toggles (double
    // click, two tabs) could both observe the same state and both return it,
    // leaving the server opposite to the client's local toggle. Serialize
    // toggles of the same bookmark with a transaction-scoped advisory lock
    // so each flip observes the previous flip's committed state.
    return db.transaction(async (tx) => {
      const txDb = tx as unknown as AppPgDatabase;
      await txDb.execute(sql`SELECT pg_advisory_xact_lock(hashtext('codenova-bookmark'), hashtext(${lockKey}))`);
      const [existing] = await txDb
        .select()
        .from(schema.lessonBookmarks)
        .where(
          and(
            eq(schema.lessonBookmarks.userId, userId),
            eq(schema.lessonBookmarks.courseSlug, courseSlug),
            eq(schema.lessonBookmarks.lessonSlug, lessonSlug),
            eq(schema.lessonBookmarks.kind, kind),
          ),
        );
      if (existing) {
        await txDb.delete(schema.lessonBookmarks).where(eq(schema.lessonBookmarks.id, existing.id));
        return { active: false };
      }
      await txDb.insert(schema.lessonBookmarks).values({ userId, courseSlug, lessonSlug, kind }).onConflictDoNothing();
      return { active: true };
    });
  },
};

/** UTC day key, YYYY-MM-DD — matches the service's bucketing exactly. */
function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Sparse per-day counts over an already-filtered row set (bounded to the window). */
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
    const db = await getPgDb();
    await db.insert(schema.auditLogs).values({ userId, action, meta: meta ? JSON.stringify(meta) : null });
  },

  async list({ actionPrefix, page, perPage }): Promise<AuditLogPage> {
    const db = await getPgDb();
    const offset = (page - 1) * perPage;
    // Prefix was allowlist-validated by the service; strip LIKE wildcards anyway.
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
    const rows = await (where ? base.where(where) : base)
      .orderBy(desc(schema.auditLogs.createdAt), desc(schema.auditLogs.id))
      .limit(perPage)
      .offset(offset);
    const countBase = db.select({ value: count() }).from(schema.auditLogs);
    const [totalRow] = await (where ? countBase.where(where) : countBase);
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
    // Authorization input must never throw on malformed ids: an invalid id
    // simply has no roles (and therefore no admin access).
    if (!Number.isInteger(userId) || userId <= 0) return [];
    const db = await getPgDb();
    const rows = await db
      .select({ role: schema.userRoles.role })
      .from(schema.userRoles)
      .where(eq(schema.userRoles.userId, userId))
      // Deterministic order: PostgreSQL returns heap order otherwise, which
      // made role lists (and their assertions/UI) vary between runs.
      .orderBy(schema.userRoles.role);
    return normalizeRoles(rows.map((row) => row.role));
  },

  async grantRole(userId, role) {
    if (!Number.isInteger(userId) || userId <= 0 || !role.trim()) return;
    const db = await getPgDb();
    await db
      .insert(schema.userRoles)
      .values({ userId, role: role.trim() })
      .onConflictDoNothing();
  },
};

/** Drizzle `count()` is typed as number, but coerce defensively anyway. */
function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const adminRepo: AdminRepository = {
  async getOverviewStats(): Promise<AdminOverviewStats> {
    const db = await getPgDb();
    const now = Date.now();
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const since30d = new Date(now - 30 * 24 * 60 * 60 * 1000);

    // All counts are independent, so they run in parallel. Every value is a
    // real COUNT over the live tables — the dashboard never shows estimates.
    const [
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
    ] = await Promise.all([
      db.select({ value: count() }).from(schema.users),
      db.select({ value: count() }).from(schema.userRoles).where(eq(schema.userRoles.role, "admin")),
      db.select({ value: count() }).from(schema.userRoles).where(eq(schema.userRoles.role, "mentor")),
      db.select({ value: count() }).from(schema.courses),
      db.select({ value: count() }).from(schema.courses).where(eq(schema.courses.published, true)),
      db.select({ value: count() }).from(schema.lessons),
      db.select({ value: count() }).from(schema.exercises),
      db.select({ value: count() }).from(schema.enrollments),
      db.select({ value: count() }).from(schema.lessonProgress).where(eq(schema.lessonProgress.status, "completed")),
      db.select({ value: count() }).from(schema.lessonProgress).where(eq(schema.lessonProgress.status, "in_progress")),
      db.select({ value: countDistinct(schema.lessonProgress.userId) }).from(schema.lessonProgress),
      db.select({ value: count() }).from(schema.quizAttempts),
      // Same server pass threshold as grading (60%): score/total >= 60%.
      db
        .select({ value: count() })
        .from(schema.quizAttempts)
        .where(sql`${schema.quizAttempts.score} * 100 >= ${schema.quizAttempts.total} * ${QUIZ_PASS_PERCENT}`),
      db.select({ value: count() }).from(schema.submissions),
      db.select({ value: count() }).from(schema.submissionHistory),
      db.select({ value: count() }).from(schema.lessonNotes),
      db.select({ value: count() }).from(schema.lessonBookmarks),
      db.select({ value: count() }).from(schema.auditLogs),
      db.select({ value: count() }).from(schema.users).where(gte(schema.users.createdAt, since7d)),
      db.select({ value: count() }).from(schema.users).where(gte(schema.users.createdAt, since30d)),
    ]);

    return {
      users: toCount(users[0]?.value),
      admins: toCount(admins[0]?.value),
      mentors: toCount(mentors[0]?.value),
      courses: toCount(courses[0]?.value),
      publishedCourses: toCount(publishedCourses[0]?.value),
      lessons: toCount(lessons[0]?.value),
      exercises: toCount(exercises[0]?.value),
      enrollments: toCount(enrollments[0]?.value),
      completedLessons: toCount(completedLessons[0]?.value),
      inProgressLessons: toCount(inProgressLessons[0]?.value),
      activeLearners: toCount(activeLearners[0]?.value),
      quizAttempts: toCount(quizAttempts[0]?.value),
      passedQuizAttempts: toCount(passedQuizAttempts[0]?.value),
      submissions: toCount(submissions[0]?.value),
      submissionHistory: toCount(submissionHistory[0]?.value),
      notes: toCount(notes[0]?.value),
      bookmarks: toCount(bookmarks[0]?.value),
      auditLogs: toCount(auditLogs[0]?.value),
      newUsers7d: toCount(newUsers7d[0]?.value),
      newUsers30d: toCount(newUsers30d[0]?.value),
    };
  },

  async getReportsSnapshot(): Promise<AdminReportsSnapshot> {
    const db = await getPgDb();
    const since = new Date(Date.now() - (REPORTS_WINDOW_DAYS - 1) * 24 * 60 * 60 * 1000);
    // Bounded to the 14-day window: rows are few, so JS-side UTC bucketing
    // (driver-agnostic, exact) is used instead of dialect-specific SQL.
    const [userRows, enrollmentRows, completionRows, topCourses] = await Promise.all([
      db.select({ day: schema.users.createdAt }).from(schema.users).where(gte(schema.users.createdAt, since)),
      db.select({ day: schema.enrollments.enrolledAt }).from(schema.enrollments).where(gte(schema.enrollments.enrolledAt, since)),
      db
        .select({ day: schema.lessonProgress.completedAt })
        .from(schema.lessonProgress)
        .where(and(eq(schema.lessonProgress.status, "completed"), gte(schema.lessonProgress.completedAt, since))),
      db
        .select({ slug: schema.courses.slug, title: schema.courses.title, enrollments: count() })
        .from(schema.enrollments)
        .innerJoin(schema.courses, eq(schema.enrollments.courseId, schema.courses.id))
        .groupBy(schema.courses.id, schema.courses.slug, schema.courses.title)
        .orderBy(desc(count()))
        .limit(5),
    ]);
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
    const db = await getPgDb();
    const rows = await db.select().from(schema.siteSettings);
    return rows.map((row) => ({ key: row.key, value: row.value, updatedBy: row.updatedBy ?? null, updatedAt: row.updatedAt }));
  },

  async applyChanges(actorId, entries) {
    if (entries.length === 0) return { changedKeys: [] };
    const db = await getPgDb();
    return db.transaction(async (tx) => {
      const txDb = tx as unknown as AppPgDatabase;
      // Serialize with every other privileged admin write (see admin-guard-lock).
      await txDb.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
      const keys = entries.map((entry) => entry.key);
      const current = await txDb.select().from(schema.siteSettings).where(inArray(schema.siteSettings.key, keys));
      const currentByKey = new Map(current.map((row) => [row.key, row.value]));
      const changed = entries.filter((entry) => currentByKey.get(entry.key) !== entry.value);
      if (changed.length === 0) {
        // A no-op is not a write: nothing is upserted, no audit row is written.
        return { changedKeys: [] };
      }
      for (const entry of changed) {
        await txDb
          .insert(schema.siteSettings)
          .values({ key: entry.key, value: entry.value, updatedBy: actorId })
          .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value: entry.value, updatedBy: actorId, updatedAt: new Date() } });
      }
      await txDb.insert(schema.auditLogs).values({
        userId: actorId,
        action: "admin.settings.update",
        meta: JSON.stringify({ keys: changed.map((entry) => entry.key) }),
      });
      return { changedKeys: changed.map((entry) => entry.key) };
    });
  },
};

export function createPostgresRepositories(): AppRepositories {
  return {
    users: usersRepo,
    progress: progressRepo,
    quiz: quizRepo,
    personal: personalRepo,
    audit: auditRepo,
    roles: rolesRepo,
    admin: adminRepo,
    adminUsers: createPgAdminUserRepository(),
    adminCourses: createPgAdminCourseRepository(),
    adminContent: createPgAdminContentRepository(),
    settings: settingsRepo,
    blog: createPgBlogRepository(),
    learning: createPgLearningRepository(),
    search: createPgSearchRepository(),
    projects: createPgProjectRepository(),
    certificates: createPgCertificateRepository(),
    novaverse: createPgNovaVerseRepository(),
  };
}
