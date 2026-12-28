// PostgreSQL implementation of the admin course repository.
//
// Write rules mirror admin user management on purpose:
//   1. one transaction;
//   2. the shared transaction-scoped advisory lock (ADMIN_GUARD_LOCK) that
//      serializes all privileged admin writes;
//   3. the row(s) re-read INSIDE the lock;
//   4. the write and its audit_logs row commit together. A no-op is not a
//      write and produces no audit row.
//
// Reads are real COUNT/GROUP BY over the live tables — the panel shows no
// estimates and no fabricated analytics. The public catalog projection
// (published courses only, ordered) is intentionally the same query the
// admin module uses, so the two can never disagree about what is live.
import { and, asc, count, countDistinct, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import type { AppPgDatabase } from "@/db/pg-types";
import * as schema from "@/db/schema.pg";
import { QUIZ_PASS_PERCENT } from "@/features/quiz/grading";
import { ADMIN_GUARD_LOCK } from "./admin-guard-lock";
import type {
  AdminCourseDetail,
  AdminCourseListQuery,
  AdminCourseListResult,
  AdminCourseMutationResult,
  AdminCourseRepository,
  AdminCourseRow,
  AdminCourseSort,
  NewCourseDraft,
} from "./types";

/** Escapes LIKE wildcards so a search for "100%" or "a_b" matches literally. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function parseFinalProject(raw: string | null | undefined): unknown {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function toRow(row: schema.CourseRow, lessonCountActual: number, exerciseCount: number): AdminCourseRow {
  return {
    slug: row.slug,
    title: row.title,
    description: row.description,
    language: row.language,
    level: row.level,
    published: row.published,
    order: row.orderIndex,
    lessonCount: row.lessonCount,
    lessonCountActual,
    exerciseCount,
    durationMinutes: row.durationMinutes,
    runnerAvailability: row.runnerAvailability,
    prerequisiteCourseSlugs: parseStringArray(row.prerequisiteCourseSlugs),
    nextCourseSlug: row.nextCourseSlug ?? null,
    finalProject: parseFinalProject(row.finalProject),
    createdAt: row.createdAt,
  };
}

/** Live per-course lesson/exercise counts, keyed by course id. One round trip each. */
async function courseContentCounts(
  db: AppPgDatabase,
  courseIds: readonly number[],
): Promise<Map<number, { lessons: number; exercises: number }>> {
  const byCourse = new Map<number, { lessons: number; exercises: number }>();
  if (courseIds.length === 0) return byCourse;
  const ids = [...courseIds];

  const lessonRows = await db
    .select({ courseId: schema.lessons.courseId, value: count() })
    .from(schema.lessons)
    .where(inArray(schema.lessons.courseId, ids))
    .groupBy(schema.lessons.courseId);
  for (const row of lessonRows) {
    byCourse.set(row.courseId, { lessons: toCount(row.value), exercises: 0 });
  }

  const exerciseRows = await db
    .select({ courseId: schema.exercises.courseId, value: count() })
    .from(schema.exercises)
    .where(inArray(schema.exercises.courseId, ids))
    .groupBy(schema.exercises.courseId);
  for (const row of exerciseRows) {
    const entry = byCourse.get(row.courseId) ?? { lessons: 0, exercises: 0 };
    entry.exercises = toCount(row.value);
    byCourse.set(row.courseId, entry);
  }

  return byCourse;
}

function orderFor(sort: AdminCourseSort): SQL[] {
  switch (sort) {
    case "newest":
      return [desc(schema.courses.createdAt), desc(schema.courses.id)];
    case "oldest":
      return [asc(schema.courses.createdAt), asc(schema.courses.id)];
    case "title":
      return [asc(schema.courses.title), asc(schema.courses.id)];
    case "order":
    default:
      return [asc(schema.courses.orderIndex), asc(schema.courses.id)];
  }
}

function buildListConditions(query: AdminCourseListQuery): SQL[] {
  const conditions: SQL[] = [];

  const term = query.search.trim();
  if (term) {
    const pattern = `%${escapeLike(term)}%`;
    const combined = sql`(${ilike(schema.courses.title, pattern)} or ${ilike(schema.courses.slug, pattern)})`;
    conditions.push(combined);
  }

  if (query.status === "published") conditions.push(eq(schema.courses.published, true));
  else if (query.status === "draft") conditions.push(eq(schema.courses.published, false));

  return conditions;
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
  // Never log emails, names or other PII — a course slug is enough to attribute the change.
  await db.insert(schema.auditLogs).values({ userId: actorId, action, meta: JSON.stringify(meta) });
}

async function loadCourseRow(db: AppPgDatabase, slug: string): Promise<AdminCourseRow | null> {
  const [row] = await db.select().from(schema.courses).where(eq(schema.courses.slug, slug)).limit(1);
  if (!row) return null;
  const counts = await courseContentCounts(db, [row.id]);
  const entry = counts.get(row.id) ?? { lessons: 0, exercises: 0 };
  return toRow(row, entry.lessons, entry.exercises);
}

export function createPgAdminCourseRepository(): AdminCourseRepository {
  return {
    async listCourses(query): Promise<AdminCourseListResult> {
      const db = await getPgDb();
      const conditions = buildListConditions(query);
      const where = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await db.select({ value: count() }).from(schema.courses).where(where);
      const rows = await db
        .select()
        .from(schema.courses)
        .where(where)
        .orderBy(...orderFor(query.sort))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      const counts = await courseContentCounts(db, rows.map((row) => row.id));
      return {
        total: toCount(totalRow?.value),
        items: rows.map((row) => {
          const entry = counts.get(row.id) ?? { lessons: 0, exercises: 0 };
          return toRow(row, entry.lessons, entry.exercises);
        }),
      };
    },

    async getCourse(slug): Promise<AdminCourseDetail | null> {
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) return null;
      const db = await getPgDb();
      const [row] = await db.select().from(schema.courses).where(eq(schema.courses.slug, slug)).limit(1);
      if (!row) return null;

      const counts = await courseContentCounts(db, [row.id]);
      const entry = counts.get(row.id) ?? { lessons: 0, exercises: 0 };
      const base = toRow(row, entry.lessons, entry.exercises);

      const [
        enrollments,
        completed,
        inProgress,
        activeLearners,
        quizAttempts,
        passedQuizAttempts,
        submissions,
      ] = await Promise.all([
        db.select({ value: count() }).from(schema.enrollments).where(eq(schema.enrollments.courseId, row.id)),
        db
          .select({ value: count() })
          .from(schema.lessonProgress)
          .where(and(eq(schema.lessonProgress.courseSlug, slug), eq(schema.lessonProgress.status, "completed"))),
        db
          .select({ value: count() })
          .from(schema.lessonProgress)
          .where(and(eq(schema.lessonProgress.courseSlug, slug), eq(schema.lessonProgress.status, "in_progress"))),
        db
          .select({ value: countDistinct(schema.lessonProgress.userId) })
          .from(schema.lessonProgress)
          .where(eq(schema.lessonProgress.courseSlug, slug)),
        db.select({ value: count() }).from(schema.quizAttempts).where(eq(schema.quizAttempts.courseSlug, slug)),
        db
          .select({ value: count() })
          .from(schema.quizAttempts)
          .where(
            and(
              eq(schema.quizAttempts.courseSlug, slug),
              sql`${schema.quizAttempts.score} * 100 >= ${schema.quizAttempts.total} * ${QUIZ_PASS_PERCENT}`,
            ),
          ),
        db
          .select({ value: count() })
          .from(schema.submissions)
          .innerJoin(schema.exercises, eq(schema.submissions.exerciseId, schema.exercises.id))
          .where(eq(schema.exercises.courseId, row.id)),
      ]);

      return {
        ...base,
        enrollmentCount: toCount(enrollments[0]?.value),
        completedLessons: toCount(completed[0]?.value),
        inProgressLessons: toCount(inProgress[0]?.value),
        activeLearners: toCount(activeLearners[0]?.value),
        quizAttempts: toCount(quizAttempts[0]?.value),
        passedQuizAttempts: toCount(passedQuizAttempts[0]?.value),
        submissions: toCount(submissions[0]?.value),
      };
    },

    async listPublishedCatalog(): Promise<AdminCourseRow[]> {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.published, true))
        .orderBy(asc(schema.courses.orderIndex), asc(schema.courses.id));
      const counts = await courseContentCounts(db, rows.map((row) => row.id));
      return rows.map((row) => {
        const entry = counts.get(row.id) ?? { lessons: 0, exercises: 0 };
        // The catalog shows the content-derived lesson count when present;
        // a live COUNT(*) backstops admin-created courses that have none yet.
        const lessonCountActual = entry.lessons;
        const effective = row.lessonCount > 0 || lessonCountActual === 0 ? row.lessonCount : lessonCountActual;
        return toRow({ ...row, lessonCount: effective }, lessonCountActual, entry.exercises);
      });
    },

    async setPublished({ actorId, slug, published }): Promise<AdminCourseMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [row] = await txDb.select().from(schema.courses).where(eq(schema.courses.slug, slug)).limit(1);
        if (!row) {
          await writeAudit(txDb, actorId, "admin.course.denied", { operation: "course.setPublished", courseSlug: slug, reason: "not_found" });
          return { ok: false, reason: "not_found" };
        }
        if (row.published === published) {
          // Idempotent no-op: nothing changes, nothing is audited.
          const current = await loadCourseRow(txDb, slug);
          return current ? { ok: true, changed: false, course: current } : { ok: false, reason: "not_found" };
        }
        await txDb.update(schema.courses).set({ published }).where(eq(schema.courses.id, row.id));
        await writeAudit(txDb, actorId, published ? "admin.course.publish" : "admin.course.unpublish", {
          courseSlug: slug,
          published,
        });
        const updated = await loadCourseRow(txDb, slug);
        return updated ? { ok: true, changed: true, course: updated } : { ok: false, reason: "not_found" };
      });
    },

    async move({ actorId, slug, direction }): Promise<AdminCourseMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        // Read the full ordering inside the lock; the move is a position swap,
        // so a neighbor must exist on both sides of the transaction.
        const ordered = await txDb
          .select({ id: schema.courses.id, slug: schema.courses.slug, orderIndex: schema.courses.orderIndex })
          .from(schema.courses)
          .orderBy(asc(schema.courses.orderIndex), asc(schema.courses.id));

        const index = ordered.findIndex((entry) => entry.slug === slug);
        if (index === -1) {
          await writeAudit(txDb, actorId, "admin.course.denied", { operation: "course.move", courseSlug: slug, reason: "not_found" });
          return { ok: false, reason: "not_found" };
        }
        const neighborIndex = direction === "up" ? index - 1 : index + 1;
        if (neighborIndex < 0 || neighborIndex >= ordered.length) {
          return { ok: false, reason: "no_neighbor" };
        }

        const target = ordered[index];
        const neighbor = ordered[neighborIndex];
        await txDb.update(schema.courses).set({ orderIndex: neighbor.orderIndex }).where(eq(schema.courses.id, target.id));
        await txDb.update(schema.courses).set({ orderIndex: target.orderIndex }).where(eq(schema.courses.id, neighbor.id));
        await writeAudit(txDb, actorId, "admin.course.move", {
          courseSlug: slug,
          direction,
          orderFrom: target.orderIndex,
          orderTo: neighbor.orderIndex,
        });

        const updated = await loadCourseRow(txDb, slug);
        return updated ? { ok: true, changed: true, course: updated } : { ok: false, reason: "not_found" };
      });
    },

    async createDraft(input): Promise<AdminCourseMutationResult> {
      const db = await getPgDb();
      const { actorId, slug, title, description, language, level, durationMinutes } = input;
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const [existing] = await txDb.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, slug)).limit(1);
        if (existing) {
          await writeAudit(txDb, actorId, "admin.course.denied", { operation: "course.create", courseSlug: slug, reason: "slug_taken" });
          return { ok: false, reason: "slug_taken" };
        }

        const [maxRow] = await txDb
          .select({ value: sql<number>`coalesce(max(${schema.courses.orderIndex}), 0)` })
          .from(schema.courses);
        const orderIndex = toCount(maxRow?.value) + 1;

        await txDb.insert(schema.courses).values({
          slug,
          title,
          description,
          language,
          level,
          published: false,
          orderIndex,
          lessonCount: 0,
          durationMinutes,
          runnerAvailability: "display-only",
          prerequisiteCourseSlugs: "[]",
          nextCourseSlug: null,
          finalProject: "{}",
        });
        await writeAudit(txDb, actorId, "admin.course.create", { courseSlug: slug, published: false });

        const created = await loadCourseRow(txDb, slug);
        return created ? { ok: true, changed: true, course: created } : { ok: false, reason: "not_found" };
      });
    },
  };
}
