// REFERENCE IMPLEMENTATION — Prisma ORM 7 + MySQL (production path).
//
// This file is intentionally OUTSIDE the app's tsconfig/eslint scope because
// the generated Prisma client (`generated/prisma/client`) cannot be produced
// in network-restricted environments (Prisma engines download from
// binaries.prisma.sh). On a machine with MySQL + open network:
//
//   1. npx prisma migrate dev --name learning_engine   (creates tables + generates client)
//   2. copy this file to src/server/repositories/prisma.ts
//   3. fix the imports to the "@/..." alias (marked below)
//   4. point getRepositories() in src/server/repositories/index.ts at
//      createPrismaRepositories()
//
// It implements EXACTLY the same interfaces as the live SQLite driver, so no
// UI/action/route code changes are required.
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
// After copying into src/, use the "@/" alias for these two imports:
import { PrismaClient } from "../../generated/prisma/client.js";
import { localDayISO } from "../../src/lib/dates";
import type {
  AppRepositories,
  AuditRepository,
  MergedQuizAttemptDTO,
  NewQuizAttempt,
  PersonalRepository,
  ProgressRepository,
  ProgressSnapshotDTO,
  QuizRepository,
  SubmissionHistoryRecord,
  UserRecord,
  UserRepository,
} from "../../src/server/repositories/types";
import type {
  BookmarkKind,
  LessonBookmarkRecord,
  LessonNoteRecord,
  QuizAnswerResult,
  QuizAttemptRecord,
  QuizType,
} from "../../src/types";

const globalForPrisma = globalThis as typeof globalThis & { __codenovaPrisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  if (globalForPrisma.__codenovaPrisma) return globalForPrisma.__codenovaPrisma;

  const adapter = new PrismaMariaDb(process.env.PRISMA_DATABASE_URL!);
  const prisma = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") globalForPrisma.__codenovaPrisma = prisma;
  return prisma;
}

export class RepositoryNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepositoryNotFoundError";
  }
}

const MAX_SNAPSHOT_QUIZ_ATTEMPTS = 2000;
const MAX_SNAPSHOT_NOTES = 500;
const MAX_SNAPSHOT_BOOKMARKS = 500;

const usersRepo: UserRepository = {
  async createUser(input) {
    const prisma = getPrisma();
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        roles: { create: { role: "learner" } },
      },
    });
    return toUserRecord(user);
  },

  async findByEmail(email) {
    const user = await getPrisma().user.findUnique({ where: { email: email.toLowerCase() } });
    return user ? toUserRecord(user) : null;
  },

  async findById(id) {
    const user = await getPrisma().user.findUnique({ where: { id } });
    return user ? toUserRecord(user) : null;
  },
};

function toUserRecord(user: { id: number; name: string; email: string; passwordHash: string; createdAt: Date }): UserRecord {
  return { id: user.id, name: user.name, email: user.email, passwordHash: user.passwordHash, createdAt: user.createdAt };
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

function toAttemptRecord(row: {
  id: number;
  quizType: string;
  courseSlug: string;
  lessonSlug: string | null;
  score: number;
  total: number;
  answers: string;
  createdAt: Date;
}): QuizAttemptRecord {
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
    passed: percent >= 60,
    createdAt: row.createdAt.toISOString(),
    answers: parseAnswers(row.answers),
  };
}

async function findLessonId(prisma: PrismaClient, courseSlug: string, lessonSlug: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { slug: lessonSlug, course: { slug: courseSlug } },
    select: { id: true },
  });
  return lesson?.id ?? null;
}

const progressRepo: ProgressRepository = {
  async getSnapshot(userId) {
    const prisma = getPrisma();
    const [lessonRows, submissionRows, attemptRows, noteRows, bookmarkRows] = await Promise.all([
      prisma.lessonProgress.findMany({ where: { userId } }),
      prisma.submission.findMany({ where: { userId, status: "pass" } }),
      prisma.quizAttempt.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      prisma.lessonNote.findMany({ where: { userId } }),
      prisma.lessonBookmark.findMany({ where: { userId } }),
    ]);

    const snapshot: ProgressSnapshotDTO = { lessons: {}, exercises: {}, learningDays: [] };
    const days = new Set<string>();

    for (const row of lessonRows) {
      const completed = row.status === "completed";
      snapshot.lessons[`${row.courseSlug}:${row.lessonSlug}`] = {
        courseSlug: row.courseSlug,
        lessonSlug: row.lessonSlug,
        completed,
        status: completed ? "completed" : "in_progress",
        ...(completed && row.completedAt ? { completedAt: row.completedAt.toISOString() } : {}),
        updatedAt: row.updatedAt.toISOString(),
      };
      if (completed && row.completedAt) days.add(localDayISO(row.completedAt));
    }
    for (const row of submissionRows) {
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
    const prisma = getPrisma();
    const lesson = await prisma.lesson.findFirst({
      where: { slug: lessonSlug, course: { slug: courseSlug } },
      include: { course: { select: { id: true } } },
    });
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId: lesson.course.id } },
      create: { userId, courseId: lesson.course.id },
      update: {},
    });
    const startedAtDate = startedAt === undefined ? new Date() : new Date(startedAt);
    if (!Number.isFinite(startedAtDate.getTime())) {
      throw new Error("Invalid lesson start timestamp");
    }

    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: lesson.id } },
      create: { userId, lessonId: lesson.id, courseSlug, lessonSlug, status: "in_progress", updatedAt: startedAtDate },
      update: { updatedAt: startedAtDate },
    });
  },

  async markLessonComplete(userId, courseSlug, lessonSlug, completedAt) {
    const prisma = getPrisma();
    const lesson = await prisma.lesson.findFirst({
      where: { slug: lessonSlug, course: { slug: courseSlug } },
      include: { course: { select: { id: true } } },
    });
    if (!lesson) throw new RepositoryNotFoundError(`lesson not found: ${courseSlug}/${lessonSlug}`);

    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId: lesson.course.id } },
      create: { userId, courseId: lesson.course.id },
      update: {},
    });
    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid lesson completion timestamp");
    }
    const effective = completedAtDate ?? new Date();

    const existing = await prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId, lessonId: lesson.id } } });
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: lesson.id } },
      create: { userId, lessonId: lesson.id, courseSlug, lessonSlug, status: "completed", completedAt: effective, updatedAt: effective },
      update: {
        status: "completed",
        completedAt: existing?.completedAt && existing.completedAt < effective ? existing.completedAt : effective,
        updatedAt: effective,
      },
    });
  },

  async markExerciseComplete(userId, exerciseSlug, code, completedAt) {
    const prisma = getPrisma();
    const exercise = await prisma.exercise.findUnique({ where: { slug: exerciseSlug } });
    if (!exercise) throw new RepositoryNotFoundError(`exercise not found: ${exerciseSlug}`);

    const completedAtDate = completedAt === undefined ? undefined : new Date(completedAt);
    if (completedAtDate && !Number.isFinite(completedAtDate.getTime())) {
      throw new Error("Invalid exercise completion timestamp");
    }

    await prisma.submission.upsert({
      where: { userId_exerciseId: { userId, exerciseId: exercise.id } },
      create: {
        userId,
        exerciseId: exercise.id,
        exerciseSlug,
        code: code ?? "",
        status: "pass",
        ...(completedAtDate ? { createdAt: completedAtDate } : {}),
      },
      update: { status: "pass", ...(code === undefined ? {} : { code }) },
    });
    if (completedAtDate) {
      await prisma.submission.updateMany({
        where: { userId, exerciseId: exercise.id, createdAt: { gt: completedAtDate } },
        data: { createdAt: completedAtDate },
      });
    }
  },

  async recordSubmission(userId, input) {
    const prisma = getPrisma();
    const exercise = await prisma.exercise.findUnique({ where: { slug: input.exerciseSlug }, select: { id: true } });
    await prisma.submissionHistory.create({
      data: {
        userId,
        exerciseId: exercise?.id ?? null,
        exerciseSlug: input.exerciseSlug,
        code: input.code,
        status: input.status,
      },
    });
  },

  async listSubmissionHistory(userId, filter) {
    const prisma = getPrisma();
    const limit = Math.min(Math.max(filter?.limit ?? 10, 1), 50);
    const rows = await prisma.submissionHistory.findMany({
      where: { userId, ...(filter?.exerciseSlug ? { exerciseSlug: filter.exerciseSlug } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      exerciseSlug: row.exerciseSlug,
      code: row.code,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })) satisfies SubmissionHistoryRecord[];
  },

  async mergeSnapshot(userId, snapshot) {
    for (const item of Object.values(snapshot.lessons ?? {})) {
      try {
        if (item.completed) {
          await this.markLessonComplete(userId, item.courseSlug, item.lessonSlug, item.completedAt);
        } else if (item.status === "in_progress") {
          await this.markLessonStarted(userId, item.courseSlug, item.lessonSlug, item.updatedAt);
        }
      } catch (error) {
        if (!(error instanceof RepositoryNotFoundError)) throw error;
      }
    }
    for (const item of Object.values(snapshot.exercises ?? {})) {
      try {
        await this.markExerciseComplete(userId, item.exerciseSlug, undefined, item.completedAt);
      } catch (error) {
        if (!(error instanceof RepositoryNotFoundError)) throw error;
      }
    }
    const { gradeSubmissionAgainstBank } = await import("../../src/server/services/quiz-service");
    for (const attempt of (snapshot.quizAttempts ?? []).slice(0, MAX_SNAPSHOT_QUIZ_ATTEMPTS)) {
      const graded = gradeSubmissionAgainstBank({
        quizType: attempt.quizType,
        courseSlug: attempt.courseSlug,
        lessonSlug: attempt.lessonSlug,
        answers: attempt.answers,
      });
      if (!graded) continue;
      const lessonId =
        attempt.quizType === "lesson" && attempt.lessonSlug
          ? await findLessonId(getPrisma(), attempt.courseSlug, attempt.lessonSlug)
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
    for (const note of (snapshot.notes ?? []).slice(0, MAX_SNAPSHOT_NOTES)) {
      if (!note.body.trim()) continue;
      await personalRepo.saveNote(userId, {
        courseSlug: note.courseSlug,
        lessonSlug: note.lessonSlug,
        body: note.body,
        updatedAt: note.updatedAt,
      });
    }
    for (const bookmark of (snapshot.bookmarks ?? []).slice(0, MAX_SNAPSHOT_BOOKMARKS)) {
      await getPrisma().lessonBookmark.upsert({
        where: {
          userId_courseSlug_lessonSlug_kind: {
            userId,
            courseSlug: bookmark.courseSlug,
            lessonSlug: bookmark.lessonSlug,
            kind: bookmark.kind === "favorite" ? "favorite" : "bookmark",
          },
        },
        create: {
          userId,
          courseSlug: bookmark.courseSlug,
          lessonSlug: bookmark.lessonSlug,
          kind: bookmark.kind === "favorite" ? "favorite" : "bookmark",
          ...(bookmark.createdAt ? { createdAt: new Date(bookmark.createdAt) } : {}),
        },
        update: {},
      });
    }
    return this.getSnapshot(userId);
  },
};

const quizRepo: QuizRepository = {
  async recordAttempt(userId, attempt: NewQuizAttempt): Promise<QuizAttemptRecord> {
    const prisma = getPrisma();
    const createdAtDate = attempt.createdAt === undefined ? new Date() : new Date(attempt.createdAt);
    if (!Number.isFinite(createdAtDate.getTime())) {
      throw new Error("Invalid quiz attempt timestamp");
    }

    let lessonId = attempt.lessonId ?? null;
    if (lessonId === null && attempt.quizType === "lesson" && attempt.lessonSlug) {
      lessonId = await findLessonId(prisma, attempt.courseSlug, attempt.lessonSlug);
    }

    const data = {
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

    if (data.clientKey) {
      // Idempotent replay: keep the first write.
      await prisma.quizAttempt.upsert({
        where: { clientKey: data.clientKey },
        create: data,
        update: {},
      });
      const row = await prisma.quizAttempt.findUnique({ where: { clientKey: data.clientKey } });
      if (!row) throw new RepositoryNotFoundError("quiz attempt vanished after idempotent insert");
      return toAttemptRecord(row);
    }

    const row = await prisma.quizAttempt.create({ data });
    return toAttemptRecord(row);
  },

  async listAttempts(userId, filter) {
    const prisma = getPrisma();
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const rows = await prisma.quizAttempt.findMany({
      where: {
        userId,
        ...(filter?.quizType ? { quizType: filter.quizType } : {}),
        ...(filter?.courseSlug ? { courseSlug: filter.courseSlug } : {}),
        ...(filter?.lessonSlug ? { lessonSlug: filter.lessonSlug } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return rows.map(toAttemptRecord);
  },
};

const personalRepo: PersonalRepository = {
  async listNotes(userId) {
    const rows = await getPrisma().lessonNote.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } });
    return rows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      body: row.body,
      updatedAt: row.updatedAt.toISOString(),
    })) satisfies LessonNoteRecord[];
  },

  async saveNote(userId, input) {
    const prisma = getPrisma();
    const body = input.body.slice(0, 5000);
    const updatedAtDate = input.updatedAt === undefined ? new Date() : new Date(input.updatedAt);
    if (!Number.isFinite(updatedAtDate.getTime())) {
      throw new Error("Invalid note timestamp");
    }

    const existing = await prisma.lessonNote.findUnique({
      where: { userId_courseSlug_lessonSlug: { userId, courseSlug: input.courseSlug, lessonSlug: input.lessonSlug } },
    });
    if (existing && existing.updatedAt.getTime() >= updatedAtDate.getTime()) {
      return { courseSlug: existing.courseSlug, lessonSlug: existing.lessonSlug, body: existing.body, updatedAt: existing.updatedAt.toISOString() };
    }
    const row = await prisma.lessonNote.upsert({
      where: { userId_courseSlug_lessonSlug: { userId, courseSlug: input.courseSlug, lessonSlug: input.lessonSlug } },
      create: { userId, courseSlug: input.courseSlug, lessonSlug: input.lessonSlug, body, updatedAt: updatedAtDate },
      update: { body, updatedAt: updatedAtDate },
    });
    return { courseSlug: row.courseSlug, lessonSlug: row.lessonSlug, body: row.body, updatedAt: row.updatedAt.toISOString() };
  },

  async deleteNote(userId, courseSlug, lessonSlug) {
    await getPrisma().lessonNote.deleteMany({ where: { userId, courseSlug, lessonSlug } });
  },

  async listBookmarks(userId, kind) {
    const rows = await getPrisma().lessonBookmark.findMany({
      where: { userId, ...(kind ? { kind } : {}) },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      courseSlug: row.courseSlug,
      lessonSlug: row.lessonSlug,
      kind: (row.kind === "favorite" ? "favorite" : "bookmark") as BookmarkKind,
      createdAt: row.createdAt.toISOString(),
    })) satisfies LessonBookmarkRecord[];
  },

  async toggleBookmark(userId, courseSlug, lessonSlug, kind) {
    const prisma = getPrisma();
    const existing = await prisma.lessonBookmark.findUnique({
      where: { userId_courseSlug_lessonSlug_kind: { userId, courseSlug, lessonSlug, kind } },
    });
    if (existing) {
      await prisma.lessonBookmark.delete({ where: { id: existing.id } });
      return { active: false };
    }
    await prisma.lessonBookmark.upsert({
      where: { userId_courseSlug_lessonSlug_kind: { userId, courseSlug, lessonSlug, kind } },
      create: { userId, courseSlug, lessonSlug, kind },
      update: {},
    });
    return { active: true };
  },
};

const auditRepo: AuditRepository = {
  async log(userId, action, meta) {
    await getPrisma().auditLog.create({
      data: { userId, action, meta: meta ? JSON.stringify(meta) : null },
    });
  },
};

export function createPrismaRepositories(): AppRepositories {
  return { users: usersRepo, progress: progressRepo, quiz: quizRepo, personal: personalRepo, audit: auditRepo };
}
