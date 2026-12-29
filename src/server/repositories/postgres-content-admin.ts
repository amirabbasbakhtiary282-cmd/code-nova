// PostgreSQL implementation of the admin content repository (Phase 1, Content Studio).
//
// Guarantees (identical in spirit to admin user management):
//   1. every write is ONE transaction;
//   2. the shared transaction-scoped advisory lock (ADMIN_GUARD_LOCK) serializes
//      all privileged admin writes;
//   3. the row is re-read FOR UPDATE inside the lock;
//   4. a content_revisions snapshot of the PRE-CHANGE image is written inside
//      the same transaction — rollback can never lose the current state;
//   5. the audit_logs row commits with the write; a no-op is not a write.
//
// Reads are real: live COUNTs and joins over the existing tables, never estimates.
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import type { AppPgDatabase } from "@/db/pg-types";
import * as schema from "@/db/schema.pg";
import { ADMIN_GUARD_LOCK } from "./admin-guard-lock";
import {
  parseCodeExample,
  parseCommonMistakes,
  parseLessonExercises,
  parseStringArray,
  stringifyJson,
} from "@/server/services/content-json";
import type {
  AdminContentRepository,
  AdminExerciseDetail,
  AdminExerciseListQuery,
  AdminExerciseListResult,
  AdminExerciseRow,
  AdminLessonDetail,
  AdminLessonListQuery,
  AdminLessonListResult,
  AdminLessonRow,
  ContentRevisionSummary,
  ContentStatus,
  ExerciseMutationResult,
  ExercisePatch,
  LessonMutationResult,
  LessonPatch,
  NewExerciseDraft,
  NewLessonDraft,
  PublicExerciseItem,
  RestoreRevisionResult,
} from "./types";
import { CONTENT_STATUSES, CONTENT_STATUS_TRANSITIONS } from "./types";
import type { Lesson } from "@/types";

/** Escapes LIKE wildcards so a search for "100%" or "a_b" matches literally. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const META_COLUMNS = {
  entityType: "entity_type",
  entityKey: "entity_key",
} as const;

function lessonEntityKey(courseSlug: string, lessonSlug: string): string {
  return `${courseSlug}/${lessonSlug}`;
}

async function lockAdminGuard(db: AppPgDatabase): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
}

async function writeAudit(
  db: AppPgDatabase,
  actorId: number,
  action: string,
  meta: Record<string, unknown>,
): Promise<void> {
  await db.insert(schema.auditLogs).values({ userId: actorId, action, meta: stringifyJson(meta) });
}

async function snapshot(
  db: AppPgDatabase,
  actorId: number,
  entityType: "lesson" | "exercise",
  entityKey: string,
  row: Record<string, unknown>,
  note: string,
): Promise<number> {
  const [inserted] = await db
    .insert(schema.contentRevisions)
    .values({ entityType, entityKey, snapshot: stringifyJson(row), note, actorId })
    .returning({ id: schema.contentRevisions.id });
  return inserted?.id ?? 0;
}

function toStatus(raw: string): ContentStatus {
  // Only real lifecycle values pass; anything unexpected falls back to the
  // safest state (draft) so unknown data can never look "published".
  return (CONTENT_STATUSES as readonly string[]).includes(raw) ? (raw as ContentStatus) : "draft";
}

/** Audit action + snapshot note for one lifecycle transition of a lesson/exercise. */
function contentTransitionAudit(
  entity: "lesson" | "exercise",
  from: ContentStatus,
  to: ContentStatus,
): { action: string; note: string } {
  const label = entity === "lesson" ? "درس" : "تمرین";
  switch (`${from}->${to}`) {
    case "draft->in_review":
      return { action: `admin.${entity}.submit_review`, note: `ارسال ${label} برای بازبینی` };
    case "in_review->approved":
      return { action: `admin.${entity}.approve`, note: `تأیید ${label}` };
    case "in_review->draft":
      return { action: `admin.${entity}.reject`, note: `رد بازبینی ${label} — بازگشت به پیش‌نویس` };
    case "approved->published":
      return { action: `admin.${entity}.publish`, note: `انتشار ${label}` };
    case "approved->draft":
      return { action: `admin.${entity}.revise`, note: `بازگشت ${label} برای بازبینی مجدد` };
    case "published->draft":
      return { action: `admin.${entity}.unpublish`, note: `لغو انتشار ${label}` };
    default:
      // Unreachable: the caller validates the transition first.
      return { action: `admin.${entity}.status`, note: `تغییر وضعیت ${label}` };
  }
}

function toAdminLessonRow(row: schema.LessonRow, courseSlug: string): AdminLessonRow {
  return {
    courseSlug,
    slug: row.slug,
    title: row.title,
    orderIndex: row.orderIndex,
    durationMinutes: row.durationMinutes,
    status: toStatus(row.status),
  };
}

function toAdminLessonDetail(row: schema.LessonRow, courseSlug: string, revisionCount: number): AdminLessonDetail {
  return {
    ...toAdminLessonRow(row, courseSlug),
    content: row.content,
    whyItMatters: row.whyItMatters,
    prerequisites: row.prerequisites,
    codeExample: parseCodeExample(row.codeExample),
    secondCodeExample: parseCodeExample(row.secondCodeExample),
    keyPoints: parseStringArray(row.keyPoints),
    mistakes: parseCommonMistakes(row.mistakes),
    stuckHints: parseStringArray(row.stuckHints),
    nextLessonHint: row.nextLessonHint,
    relatedLessonSlug: row.relatedLessonSlug,
    relatedCourseSlug: row.relatedCourseSlug ?? null,
    embeddedExercises: parseLessonExercises(row.exercise),
    revisionCount,
  };
}

function lessonRowToPublicLesson(row: schema.LessonRow, courseSlug: string): Lesson {
  const mistakes = parseCommonMistakes(row.mistakes);
  const keyPoints = parseStringArray(row.keyPoints);
  const stuckHints = parseStringArray(row.stuckHints);
  const codeExample = parseCodeExample(row.codeExample);
  const secondCodeExample = parseCodeExample(row.secondCodeExample);
  const exercises = parseLessonExercises(row.exercise);

  return {
    id: `lesson-${row.id}`,
    courseSlug,
    slug: row.slug,
    title: row.title,
    order: row.orderIndex,
    durationMinutes: row.durationMinutes,
    whyItMatters: row.whyItMatters,
    prerequisites: row.prerequisites,
    content: row.content,
    codeExample: codeExample as Lesson["codeExample"],
    secondCodeExample: secondCodeExample as Lesson["secondCodeExample"],
    // The shapes are enforced on every admin write; seeded rows came from the
    // typed content files — casts keep the tuple contract without re-validating
    // megabytes of prose on every read.
    mistakes: mistakes as unknown as Lesson["mistakes"],
    keyPoints: keyPoints as unknown as Lesson["keyPoints"],
    exercises: exercises as unknown as Lesson["exercises"],
    summary: "", // not stored; metadata falls back to whyItMatters
    nextLessonHint: row.nextLessonHint,
    stuckHints: stuckHints as unknown as Lesson["stuckHints"],
    relatedLessonSlug: row.relatedLessonSlug,
    relatedCourseSlug: row.relatedCourseSlug ?? undefined,
  };
}

function toAdminExerciseRow(row: schema.ExerciseRow, courseSlug: string, lessonSlug: string | null): AdminExerciseRow {
  return {
    slug: row.slug,
    courseSlug,
    lessonSlug,
    title: row.title,
    language: row.language,
    level: row.level,
    difficulty: row.difficulty,
    runnerAvailable: row.runnerAvailable,
    status: toStatus(row.status),
  };
}

async function exerciseContext(
  db: AppPgDatabase,
  row: schema.ExerciseRow,
): Promise<{ courseSlug: string; lessonSlug: string | null }> {
  const [[course], [lesson]] = await Promise.all([
    db.select({ slug: schema.courses.slug }).from(schema.courses).where(eq(schema.courses.id, row.courseId)).limit(1),
    row.lessonId
      ? db.select({ slug: schema.lessons.slug }).from(schema.lessons).where(eq(schema.lessons.id, row.lessonId)).limit(1)
      : Promise.resolve([]),
  ]);
  return { courseSlug: course?.slug ?? "unknown-course", lessonSlug: lesson?.slug ?? null };
}

function toAdminExerciseDetail(
  row: schema.ExerciseRow,
  context: { courseSlug: string; lessonSlug: string | null },
  revisionCount: number,
): AdminExerciseDetail {
  return {
    ...toAdminExerciseRow(row, context.courseSlug, context.lessonSlug),
    description: row.description,
    starterCode: row.starterCode,
    expectedHint: row.expectedHint,
    hint: row.hint ?? null,
    steps: parseStringArray(row.steps),
    revisionCount,
  };
}

async function revisionCount(db: AppPgDatabase, entityType: "lesson" | "exercise", entityKey: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(schema.contentRevisions)
    .where(and(eq(schema.contentRevisions.entityType, entityType), eq(schema.contentRevisions.entityKey, entityKey)));
  return toCount(row?.value);
}

export function createPgAdminContentRepository(): AdminContentRepository {
  return {
    async listLessons(query: AdminLessonListQuery): Promise<AdminLessonListResult> {
      const db = await getPgDb();
      const conditions = [];
      if (query.courseSlug) conditions.push(eq(schema.courses.slug, query.courseSlug));
      const term = query.search.trim();
      if (term) {
        const pattern = `%${escapeLike(term)}%`;
        conditions.push(or(ilike(schema.lessons.title, pattern), ilike(schema.lessons.slug, pattern))!);
      }
      if (query.status !== "all") conditions.push(eq(schema.lessons.status, query.status));

      const where = conditions.length > 0 ? and(...conditions) : undefined;
      const base = db
        .select({ value: count() })
        .from(schema.lessons)
        .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
        .where(where);
      const [totalRow] = await base;

      const rows = await db
        .select({ lesson: schema.lessons, courseSlug: schema.courses.slug })
        .from(schema.lessons)
        .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
        .where(where)
        .orderBy(asc(schema.courses.orderIndex), asc(schema.lessons.orderIndex), asc(schema.lessons.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      return {
        total: toCount(totalRow?.value),
        items: rows.map(({ lesson, courseSlug }) => toAdminLessonRow(lesson, courseSlug)),
      };
    },

    async getLesson(courseSlug, lessonSlug): Promise<AdminLessonDetail | null> {
      const db = await getPgDb();
      const [row] = await db
        .select({ lesson: schema.lessons, courseSlug: schema.courses.slug })
        .from(schema.lessons)
        .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
        .where(and(eq(schema.courses.slug, courseSlug), eq(schema.lessons.slug, lessonSlug)))
        .limit(1);
      if (!row) return null;
      const key = lessonEntityKey(courseSlug, lessonSlug);
      return toAdminLessonDetail(row.lesson, courseSlug, await revisionCount(db, "lesson", key));
    },

    async createLessonDraft(input: NewLessonDraft & { actorId: number }): Promise<LessonMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [course] = await txDb.select().from(schema.courses).where(eq(schema.courses.slug, input.courseSlug)).limit(1);
        if (!course) return { ok: false, reason: "not_found" };

        const [existing] = await txDb
          .select({ id: schema.lessons.id })
          .from(schema.lessons)
          .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, input.slug)))
          .limit(1);
        if (existing) return { ok: false, reason: "slug_taken" };

        const [maxRow] = await txDb
          .select({ value: sql<number>`coalesce(max(${schema.lessons.orderIndex}), 0)` })
          .from(schema.lessons)
          .where(eq(schema.lessons.courseId, course.id));
        const orderIndex = toCount(maxRow?.value) + 1;

        const skeleton = {
          title: input.title,
          orderIndex,
          durationMinutes: 10,
          content: "## عنوان درس\n\nمتن درس را اینجا بنویسید. (پیش‌نویس — پس از تکمیل منتشر کنید.)",
          codeExample: stringifyJson({ language: course.language === "algorithms" || course.language === "git" ? "text" : course.language, code: "// مثال کد", caption: "مثال" }),
          keyPoints: stringifyJson(["نکته کلیدی ۱", "نکته کلیدی ۲", "نکته کلیدی ۳", "نکته کلیدی ۴"]),
          exercise: stringifyJson([]),
          whyItMatters: "این مبحث در پروژه‌های واقعی به‌کار می‌آید.",
          prerequisites: "",
          secondCodeExample: stringifyJson({ language: "text", code: "// مثال دوم", caption: "مثال دوم" }),
          mistakes: stringifyJson([]),
          nextLessonHint: "",
          stuckHints: stringifyJson(["ابتدا مثال را اجرا کنید"]),
          relatedLessonSlug: "",
          relatedCourseSlug: null as string | null,
          status: "draft" as const,
        };

        const [inserted] = await txDb
          .insert(schema.lessons)
          .values({ courseId: course.id, slug: input.slug, ...skeleton })
          .returning();
        await snapshot(txDb, input.actorId, "lesson", lessonEntityKey(input.courseSlug, input.slug), inserted as unknown as Record<string, unknown>, "ایجاد پیش‌نویس");
        await writeAudit(txDb, input.actorId, "admin.lesson.create", {
          courseSlug: input.courseSlug,
          lessonSlug: input.slug,
        });

        const detail = toAdminLessonDetail(inserted, input.courseSlug, 1);
        return { ok: true, changed: true, lesson: detail };
      });
    },

    async updateLesson({ actorId, courseSlug, lessonSlug, patch, note }): Promise<LessonMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [course] = await txDb.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, courseSlug)).limit(1);
        if (!course) return { ok: false, reason: "not_found" };
        const [current] = await txDb
          .select()
          .from(schema.lessons)
          .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)))
          .limit(1)
          .for("update");
        if (!current) return { ok: false, reason: "not_found" };

        const set: Partial<schema.LessonRow> = {};
        const changed: string[] = [];
        const assign = <K extends keyof schema.LessonRow>(key: K, value: schema.LessonRow[K]) => {
          const before = current[key];
          const differs = typeof value === "object" && value !== null
            ? JSON.stringify(value) !== JSON.stringify(before)
            : before !== value;
          if (differs) {
            set[key] = value;
            changed.push(String(key));
          }
        };

        if (patch.title !== undefined) assign("title", patch.title);
        if (patch.orderIndex !== undefined) assign("orderIndex", patch.orderIndex);
        if (patch.durationMinutes !== undefined) assign("durationMinutes", patch.durationMinutes);
        if (patch.content !== undefined) assign("content", patch.content);
        if (patch.whyItMatters !== undefined) assign("whyItMatters", patch.whyItMatters);
        if (patch.prerequisites !== undefined) assign("prerequisites", patch.prerequisites);
        if (patch.nextLessonHint !== undefined) assign("nextLessonHint", patch.nextLessonHint);
        if (patch.relatedLessonSlug !== undefined) assign("relatedLessonSlug", patch.relatedLessonSlug);
        if (patch.relatedCourseSlug !== undefined) assign("relatedCourseSlug", patch.relatedCourseSlug);
        if (patch.keyPoints !== undefined) assign("keyPoints", stringifyJson(patch.keyPoints));
        if (patch.stuckHints !== undefined) assign("stuckHints", stringifyJson(patch.stuckHints));
        if (patch.mistakes !== undefined) assign("mistakes", stringifyJson(patch.mistakes));
        if (patch.codeExample !== undefined) assign("codeExample", stringifyJson(patch.codeExample));
        if (patch.secondCodeExample !== undefined) assign("secondCodeExample", stringifyJson(patch.secondCodeExample));

        if (changed.length === 0) {
          const detail = toAdminLessonDetail(current, courseSlug, await revisionCount(txDb, "lesson", lessonEntityKey(courseSlug, lessonSlug)));
          return { ok: true, changed: false, lesson: detail };
        }

        const key = lessonEntityKey(courseSlug, lessonSlug);
        await snapshot(txDb, actorId, "lesson", key, current as unknown as Record<string, unknown>, note ?? "ویرایش درس");
        const [updated] = await txDb.update(schema.lessons).set(set).where(eq(schema.lessons.id, current.id)).returning();
        await writeAudit(txDb, actorId, "admin.lesson.update", { courseSlug, lessonSlug, changed });
        return {
          ok: true,
          changed: true,
          lesson: toAdminLessonDetail(updated, courseSlug, await revisionCount(txDb, "lesson", key)),
        };
      });
    },

    async setLessonStatus({ actorId, courseSlug, lessonSlug, status }): Promise<LessonMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [course] = await txDb.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, courseSlug)).limit(1);
        if (!course) return { ok: false, reason: "not_found" };
        const [current] = await txDb
          .select()
          .from(schema.lessons)
          .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlug)))
          .limit(1)
          .for("update");
        if (!current) return { ok: false, reason: "not_found" };

        const key = lessonEntityKey(courseSlug, lessonSlug);
        if (current.status === status) {
          const detail = toAdminLessonDetail(current, courseSlug, await revisionCount(txDb, "lesson", key));
          return { ok: true, changed: false, lesson: detail };
        }
        const from = toStatus(current.status);
        if (!CONTENT_STATUS_TRANSITIONS[from].includes(status)) {
          return { ok: false, reason: "invalid_transition" };
        }

        const audit = contentTransitionAudit("lesson", from, status);
        await snapshot(txDb, actorId, "lesson", key, current as unknown as Record<string, unknown>, audit.note);
        const [updated] = await txDb.update(schema.lessons).set({ status }).where(eq(schema.lessons.id, current.id)).returning();
        await writeAudit(txDb, actorId, audit.action, {
          courseSlug,
          lessonSlug,
          from,
          status,
        });
        return {
          ok: true,
          changed: true,
          lesson: toAdminLessonDetail(updated, courseSlug, await revisionCount(txDb, "lesson", key)),
        };
      });
    },

    async listExercises(query: AdminExerciseListQuery): Promise<AdminExerciseListResult> {
      const db = await getPgDb();
      const conditions = [];
      if (query.courseSlug) conditions.push(eq(schema.courses.slug, query.courseSlug));
      const term = query.search.trim();
      if (term) {
        const pattern = `%${escapeLike(term)}%`;
        conditions.push(or(ilike(schema.exercises.title, pattern), ilike(schema.exercises.slug, pattern))!);
      }
      if (query.status !== "all") conditions.push(eq(schema.exercises.status, query.status));

      const where = conditions.length > 0 ? and(...conditions) : undefined;
      const [totalRow] = await db
        .select({ value: count() })
        .from(schema.exercises)
        .innerJoin(schema.courses, eq(schema.exercises.courseId, schema.courses.id))
        .where(where);

      const rows = await db
        .select({ exercise: schema.exercises, lessonSlug: schema.lessons.slug, courseSlug: schema.courses.slug })
        .from(schema.exercises)
        .innerJoin(schema.courses, eq(schema.exercises.courseId, schema.courses.id))
        .leftJoin(schema.lessons, eq(schema.exercises.lessonId, schema.lessons.id))
        .where(where)
        .orderBy(asc(schema.courses.orderIndex), asc(schema.lessons.orderIndex), asc(schema.exercises.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      return {
        total: toCount(totalRow?.value),
        items: rows.map(({ exercise, courseSlug, lessonSlug }) => toAdminExerciseRow(exercise, courseSlug, lessonSlug)),
      };
    },

    async getExercise(slug: string): Promise<AdminExerciseDetail | null> {
      const db = await getPgDb();
      const [row] = await db.select().from(schema.exercises).where(eq(schema.exercises.slug, slug)).limit(1);
      if (!row) return null;
      const context = await exerciseContext(db, row);
      return toAdminExerciseDetail(row, context, await revisionCount(db, "exercise", slug));
    },

    async createExerciseDraft(input: NewExerciseDraft & { actorId: number }): Promise<ExerciseMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [course] = await txDb.select().from(schema.courses).where(eq(schema.courses.slug, input.courseSlug)).limit(1);
        if (!course) return { ok: false, reason: "not_found" };

        const [existing] = await txDb.select({ id: schema.exercises.id }).from(schema.exercises).where(eq(schema.exercises.slug, input.slug)).limit(1);
        if (existing) return { ok: false, reason: "slug_taken" };

        const [inserted] = await txDb
          .insert(schema.exercises)
          .values({
            courseId: course.id,
            lessonId: null,
            slug: input.slug,
            title: input.title,
            description: "توضیح مسئله را اینجا بنویسید. (پیش‌نویس — پس از تکمیل منتشر کنید.)",
            language: course.language,
            level: "beginner",
            starterCode: "// کد شروع را اینجا بنویسید",
            expectedHint: "راهنمای حل را اینجا بنویسید.",
            steps: stringifyJson([]),
            hint: null,
            difficulty: "easy",
            runnerAvailable: course.runnerAvailability === "browser",
            status: "draft",
          })
          .returning();
        await snapshot(txDb, input.actorId, "exercise", input.slug, inserted as unknown as Record<string, unknown>, "ایجاد پیش‌نویس");
        await writeAudit(txDb, input.actorId, "admin.exercise.create", {
          exerciseSlug: input.slug,
          courseSlug: input.courseSlug,
        });

        const detail = toAdminExerciseDetail(inserted, { courseSlug: input.courseSlug, lessonSlug: null }, 1);
        return { ok: true, changed: true, exercise: detail };
      });
    },

    async updateExercise({ actorId, slug, patch, note }): Promise<ExerciseMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [current] = await txDb.select().from(schema.exercises).where(eq(schema.exercises.slug, slug)).limit(1).for("update");
        if (!current) return { ok: false, reason: "not_found" };

        const set: Partial<schema.ExerciseRow> = {};
        const changed: string[] = [];
        const assign = <K extends keyof schema.ExerciseRow>(key: K, value: schema.ExerciseRow[K]) => {
          if (current[key] !== value) {
            set[key] = value;
            changed.push(String(key));
          }
        };

        if (patch.title !== undefined) assign("title", patch.title);
        if (patch.description !== undefined) assign("description", patch.description);
        if (patch.starterCode !== undefined) assign("starterCode", patch.starterCode);
        if (patch.expectedHint !== undefined) assign("expectedHint", patch.expectedHint);
        if (patch.hint !== undefined) assign("hint", patch.hint);
        if (patch.language !== undefined) assign("language", patch.language);
        if (patch.level !== undefined) assign("level", patch.level);
        if (patch.difficulty !== undefined) assign("difficulty", patch.difficulty);
        if (patch.runnerAvailable !== undefined) assign("runnerAvailable", patch.runnerAvailable);
        if (patch.steps !== undefined) assign("steps", stringifyJson(patch.steps));

        const context = await exerciseContext(txDb, current);
        if (changed.length === 0) {
          return { ok: true, changed: false, exercise: toAdminExerciseDetail(current, context, await revisionCount(txDb, "exercise", slug)) };
        }

        await snapshot(txDb, actorId, "exercise", slug, current as unknown as Record<string, unknown>, note ?? "ویرایش تمرین");
        const [updated] = await txDb.update(schema.exercises).set(set).where(eq(schema.exercises.id, current.id)).returning();
        await writeAudit(txDb, actorId, "admin.exercise.update", { exerciseSlug: slug, changed });
        const newContext = await exerciseContext(txDb, updated);
        return { ok: true, changed: true, exercise: toAdminExerciseDetail(updated, newContext, await revisionCount(txDb, "exercise", slug)) };
      });
    },

    async setExerciseStatus({ actorId, slug, status }): Promise<ExerciseMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [current] = await txDb.select().from(schema.exercises).where(eq(schema.exercises.slug, slug)).limit(1).for("update");
        if (!current) return { ok: false, reason: "not_found" };

        const context = await exerciseContext(txDb, current);
        if (current.status === status) {
          return { ok: true, changed: false, exercise: toAdminExerciseDetail(current, context, await revisionCount(txDb, "exercise", slug)) };
        }
        const from = toStatus(current.status);
        if (!CONTENT_STATUS_TRANSITIONS[from].includes(status)) {
          return { ok: false, reason: "invalid_transition" };
        }

        const audit = contentTransitionAudit("exercise", from, status);
        await snapshot(txDb, actorId, "exercise", slug, current as unknown as Record<string, unknown>, audit.note);
        const [updated] = await txDb.update(schema.exercises).set({ status }).where(eq(schema.exercises.id, current.id)).returning();
        await writeAudit(txDb, actorId, audit.action, {
          exerciseSlug: slug,
          from,
          status,
        });
        return { ok: true, changed: true, exercise: toAdminExerciseDetail(updated, context, await revisionCount(txDb, "exercise", slug)) };
      });
    },

    async listRevisions(entityType, entityKey, limit = 20): Promise<ContentRevisionSummary[]> {
      const db = await getPgDb();
      const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
      const rows = await db
        .select({
          revision: schema.contentRevisions,
          actorName: schema.users.name,
        })
        .from(schema.contentRevisions)
        .leftJoin(schema.users, eq(schema.contentRevisions.actorId, schema.users.id))
        .where(and(eq(schema.contentRevisions.entityType, entityType), eq(schema.contentRevisions.entityKey, entityKey)))
        .orderBy(desc(schema.contentRevisions.createdAt), desc(schema.contentRevisions.id))
        .limit(safeLimit);
      return rows.map(({ revision, actorName }) => ({
        id: revision.id,
        entityType,
        entityKey,
        note: revision.note,
        actorId: revision.actorId ?? null,
        actorName: actorName ?? null,
        createdAt: revision.createdAt.toISOString(),
      }));
    },

    async restoreRevision({ actorId, revisionId }): Promise<RestoreRevisionResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [revision] = await txDb
          .select()
          .from(schema.contentRevisions)
          .where(eq(schema.contentRevisions.id, revisionId))
          .limit(1)
          .for("update");
        if (!revision) return { ok: false, reason: "not_found" };

        let snapshotData: Record<string, unknown>;
        try {
          snapshotData = JSON.parse(revision.snapshot) as Record<string, unknown>;
        } catch {
          return { ok: false, reason: "not_found" };
        }

        if (revision.entityType === "lesson") {
          const [courseSlugPart, lessonSlugPart] = revision.entityKey.split("/");
          if (!courseSlugPart || !lessonSlugPart) return { ok: false, reason: "entity_mismatch" };
          const [course] = await txDb.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, courseSlugPart)).limit(1);
          if (!course) return { ok: false, reason: "not_found" };
          const [current] = await txDb
            .select()
            .from(schema.lessons)
            .where(and(eq(schema.lessons.courseId, course.id), eq(schema.lessons.slug, lessonSlugPart)))
            .limit(1)
            .for("update");
          if (!current) return { ok: false, reason: "not_found" };

          // Current state becomes a new revision before the rollback overwrites it.
          await snapshot(txDb, actorId, "lesson", revision.entityKey, current as unknown as Record<string, unknown>, `پیش از بازگردانی به بازبینی #${revision.id}`);

          const restore = { ...current } as unknown as Record<string, unknown>;
          for (const key of Object.keys(restore)) {
            if (key === "id" || key === "courseId") continue; // identity never changes
            if (key in snapshotData && key !== "id" && key !== "courseId") restore[key] = snapshotData[key];
          }
          await txDb.update(schema.lessons).set(restore as unknown as Partial<schema.LessonRow>).where(eq(schema.lessons.id, current.id));
          await writeAudit(txDb, actorId, "admin.lesson.rollback", {
            courseSlug: courseSlugPart,
            lessonSlug: lessonSlugPart,
            restoredFrom: revision.id,
          });
          return { ok: true, restoredFrom: revision.id };
        }

        if (revision.entityType === "exercise") {
          const [current] = await txDb
            .select()
            .from(schema.exercises)
            .where(eq(schema.exercises.slug, revision.entityKey))
            .limit(1)
            .for("update");
          if (!current) return { ok: false, reason: "not_found" };

          await snapshot(txDb, actorId, "exercise", revision.entityKey, current as unknown as Record<string, unknown>, `پیش از بازگردانی به بازبینی #${revision.id}`);

          const restore = { ...current } as unknown as Record<string, unknown>;
          for (const key of Object.keys(restore)) {
            if (key === "id" || key === "courseId" || key === "lessonId") continue;
            if (key in snapshotData && key !== "id" && key !== "courseId" && key !== "lessonId") restore[key] = snapshotData[key];
          }
          await txDb.update(schema.exercises).set(restore as unknown as Partial<schema.ExerciseRow>).where(eq(schema.exercises.id, current.id));
          await writeAudit(txDb, actorId, "admin.exercise.rollback", {
            exerciseSlug: revision.entityKey,
            restoredFrom: revision.id,
          });
          return { ok: true, restoredFrom: revision.id };
        }

        return { ok: false, reason: "entity_mismatch" };
      });
    },

    async getPublicLesson(courseSlug, lessonSlug) {
      const db = await getPgDb();
      const [row] = await db
        .select({ lesson: schema.lessons, courseSlug: schema.courses.slug })
        .from(schema.lessons)
        .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
        .where(
          and(
            eq(schema.courses.slug, courseSlug),
            eq(schema.lessons.slug, lessonSlug),
            eq(schema.lessons.status, "published"),
            eq(schema.courses.published, true),
          ),
        )
        .limit(1);
      return row ? lessonRowToPublicLesson(row.lesson, courseSlug) : null;
    },

    async listPublicLessons(courseSlug) {
      const db = await getPgDb();
      const rows = await db
        .select({ lesson: schema.lessons, courseSlug: schema.courses.slug })
        .from(schema.lessons)
        .innerJoin(schema.courses, eq(schema.lessons.courseId, schema.courses.id))
        .where(and(eq(schema.courses.slug, courseSlug), eq(schema.lessons.status, "published"), eq(schema.courses.published, true)))
        .orderBy(asc(schema.lessons.orderIndex), asc(schema.lessons.id));
      return rows.map(({ lesson }) => lessonRowToPublicLesson(lesson, courseSlug));
    },

    async listPublicExerciseItems(): Promise<PublicExerciseItem[]> {
      const db = await getPgDb();
      const rows = await db
        .select({ exercise: schema.exercises, lessonSlug: schema.lessons.slug, courseSlug: schema.courses.slug })
        .from(schema.exercises)
        .innerJoin(schema.courses, eq(schema.exercises.courseId, schema.courses.id))
        .leftJoin(schema.lessons, eq(schema.exercises.lessonId, schema.lessons.id))
        .where(and(eq(schema.exercises.status, "published"), eq(schema.courses.published, true)))
        .orderBy(asc(schema.courses.orderIndex), asc(schema.exercises.id));

      return rows.map(({ exercise, courseSlug, lessonSlug }) => {
        const resolvedLessonSlug = lessonSlug ?? exercise.slug;
        return {
          id: `${exercise.slug}-exercise`,
          courseSlug,
          lessonSlug: resolvedLessonSlug,
          slug: exercise.slug,
          title: exercise.title,
          description: exercise.description,
          language: exercise.language,
          level: exercise.level === "intermediate" ? "intermediate" : "beginner",
          runnerAvailable: exercise.runnerAvailable,
          starterCode: exercise.starterCode,
          expectedHint: exercise.expectedHint,
          steps: parseStringArray(exercise.steps),
          hint: exercise.hint ?? undefined,
          difficulty: exercise.difficulty === "challenge" ? "challenge" : "easy",
        } satisfies PublicExerciseItem;
      });
    },
  };
}
