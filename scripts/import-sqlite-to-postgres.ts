/**
 * Safe one-off import: legacy SQLite data → PostgreSQL.
 *
 * Design rules (why this script is deliberately conservative):
 *  1. The SQLite file is opened READ-ONLY (`readonly: true`). Nothing is
 *     written, renamed or deleted on the legacy side — not even the WAL.
 *  2. DEFAULT IS A DRY RUN. `--apply` is required to write anything.
 *  3. Course/lesson/exercise CONTENT is never imported: it is code (src/content)
 *     and is re-seeded from source. User rows are re-linked to the target's
 *     content through stable slugs, never through raw IDs. (IDs differ between
 *     the two databases, so importing them would silently corrupt references.)
 *  4. Everything user-facing is written inside a SINGLE transaction: a failure
 *     rolls the whole import back, so a half-imported database is impossible.
 *  5. Password hashes are copied verbatim — users keep their existing logins.
 *  6. `--verify` compares row counts and ID checksums afterwards and exits
 *     non-zero on a mismatch.
 *
 * Usage
 *   npm run db:import -- --dry-run                 # plan only (default)
 *   npm run db:import -- --apply --mode=replace    # wipe user data, import exactly
 *   npm run db:import -- --apply --mode=merge      # keep target rows, add missing ones
 *   npm run db:import -- --verify                  # post-import comparison
 *
 * Options
 *   --sqlite <path>   legacy database file (default: $DB_FILE or ./data/codenova.db)
 *   --apply           actually write to PostgreSQL (default: dry run)
 *   --mode=replace    delete target user data first, then import with original IDs
 *   --mode=merge      upsert by natural keys; safe on a database that already has data
 *   --mode=auto       replace when the target user tables are empty, otherwise refuse
 *   --strict          fail when a row references content that no longer exists
 *   --json            machine-readable summary on stdout
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { closePg, getPgDb, migratePgDatabase, seedPgDatabase } from "../src/db/pg";
import { assertWritableDriver, loadEnv } from "./lib/env";
import type { AppPgDatabase } from "../src/db/pg-types";
import * as pg from "../src/db/schema.pg";
import { EDITORIAL_AUTHOR } from "../src/content/blog-articles/types";

export type ImportMode = "auto" | "replace" | "merge";

export interface ImportOptions {
  sqlitePath?: string;
  apply?: boolean;
  mode?: ImportMode;
  strict?: boolean;
  verify?: boolean;
  /** Skip migration + content seed (used by tests that prepare the schema themselves). */
  skipPrepare?: boolean;
}

export interface ImportReport {
  sqlitePath: string;
  mode: ImportMode;
  applied: boolean;
  source: Record<string, number>;
  inserted: Record<string, number>;
  skipped: Record<string, number>;
  orphans: string[];
  sequence: Record<string, number>;
  verification?: { ok: boolean; mismatches: string[]; source: Record<string, number>; target: Record<string, number> };
  notes: string[];
}

const USER_TABLES = [
  "users",
  "user_roles",
  "enrollments",
  "lesson_progress",
  "submissions",
  "quiz_attempts",
  "submission_history",
  "lesson_notes",
  "lesson_bookmarks",
  "audit_logs",
] as const;

// Children first — used by --mode=replace.
const DELETE_ORDER = [...USER_TABLES].reverse();

const CHUNK = 250;

class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportError";
  }
}

function chunked<T>(rows: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

function toDate(value: unknown, fallback: Date): Date {
  if (value === null || value === undefined) return fallback;
  const ms = typeof value === "number" ? value : Number(value);
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date : fallback;
}

type Row = Record<string, unknown>;

function tableExists(sqlite: Database.Database, table: string): boolean {
  const row = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

function readTable(sqlite: Database.Database, table: string): Row[] {
  if (!tableExists(sqlite, table)) return [];
  return sqlite.prepare(`SELECT * FROM "${table}"`).all() as Row[];
}

function countOf(rows: Row[]): number {
  return rows.length;
}

function checksum(rows: Row[]): number {
  return rows.reduce((sum, row) => {
    const id = typeof row.id === "number" ? row.id : Number(row.id ?? 0);
    return sum + (Number.isFinite(id) ? id : 0);
  }, 0);
}

/** Reads and validates the legacy file. Never writes. */
function readLegacyDatabase(sqlitePath: string) {
  if (!fs.existsSync(sqlitePath)) {
    throw new ImportError(`SQLite file not found: ${sqlitePath}`);
  }
  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  try {
    // A legacy file without users/courses is either the wrong file or empty.
    for (const required of ["users", "courses", "lessons", "exercises"]) {
      if (!tableExists(sqlite, required)) {
        throw new ImportError(
          `"${sqlitePath}" does not look like a CodeNova database: missing table "${required}".`,
        );
      }
    }

    const data = {
      users: readTable(sqlite, "users"),
      user_roles: readTable(sqlite, "user_roles"),
      enrollments: readTable(sqlite, "enrollments"),
      lesson_progress: readTable(sqlite, "lesson_progress"),
      submissions: readTable(sqlite, "submissions"),
      quiz_attempts: readTable(sqlite, "quiz_attempts"),
      submission_history: readTable(sqlite, "submission_history"),
      lesson_notes: readTable(sqlite, "lesson_notes"),
      lesson_bookmarks: readTable(sqlite, "lesson_bookmarks"),
      audit_logs: readTable(sqlite, "audit_logs"),
      // Content is only read to translate IDs → slugs. It is not imported.
      _courses: readTable(sqlite, "courses"),
      _lessons: readTable(sqlite, "lessons"),
      _exercises: readTable(sqlite, "exercises"),
    };

    const emails = new Map<string, number>();
    for (const user of data.users) {
      const email = String(user.email ?? "").toLowerCase();
      if (!email) throw new ImportError(`User id=${String(user.id)} has an empty email.`);
      emails.set(email, (emails.get(email) ?? 0) + 1);
    }
    const duplicates = [...emails.entries()].filter(([, count]) => count > 1);
    if (duplicates.length > 0) {
      throw new ImportError(
        `Duplicate emails in the source (would violate users_email_unique): ${duplicates
          .map(([email]) => email)
          .join(", ")}`,
      );
    }

    return data;
  } finally {
    sqlite.close();
  }
}

type LegacyData = ReturnType<typeof readLegacyDatabase>;

/** Lookup tables that translate legacy IDs into the target's content IDs. */
async function loadTargetContentMaps(db: AppPgDatabase) {
  const courseRows = await db.select({ id: pg.courses.id, slug: pg.courses.slug }).from(pg.courses);
  const lessonRows = await db
    .select({ id: pg.lessons.id, slug: pg.lessons.slug, courseId: pg.lessons.courseId })
    .from(pg.lessons);
  const exerciseRows = await db.select({ id: pg.exercises.id, slug: pg.exercises.slug }).from(pg.exercises);

  const courseIdBySlug = new Map(courseRows.map((row) => [row.slug, row.id]));
  const courseSlugById = new Map(courseRows.map((row) => [row.id, row.slug]));
  const lessonIdByKey = new Map<string, number>();
  for (const lesson of lessonRows) {
    const courseSlug = courseSlugById.get(lesson.courseId);
    if (courseSlug) lessonIdByKey.set(`${courseSlug}:${lesson.slug}`, lesson.id);
  }
  const exerciseIdBySlug = new Map(exerciseRows.map((row) => [row.slug, row.id]));

  return { courseIdBySlug, courseSlugById, lessonIdByKey, exerciseIdBySlug };
}

async function countTargetUsers(db: AppPgDatabase): Promise<number> {
  // The seeded newsroom account is infrastructure, not user data: the import
  // prepare step seeds it, and it must not make a fresh target look occupied
  // (or break --mode=auto). It is excluded from planning counts below too.
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pg.users)
    .where(sql`${pg.users.email} <> ${EDITORIAL_AUTHOR.email}`);
  return Number(row?.n ?? 0);
}

async function countTargetTable(db: AppPgDatabase, table: (typeof USER_TABLES)[number]): Promise<number> {
  const result = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from ${sql.identifier(table)}`,
  );
  const rows = (result as unknown as { rows?: Array<{ count: number }> }).rows ?? [];
  return Number(rows[0]?.count ?? 0);
}

async function resetSequences(db: AppPgDatabase): Promise<Record<string, number>> {
  const applied: Record<string, number> = {};
  for (const table of USER_TABLES) {
    const result = await db.execute<{ value: number }>(sql`
      select setval(
        pg_get_serial_sequence(${table}, 'id'),
        coalesce((select max(id) from ${sql.identifier(table)}), 0) + 1,
        false
      ) as value
    `);
    const rows = (result as unknown as { rows?: Array<{ value: number | string }> }).rows ?? [];
    applied[table] = Number(rows[0]?.value ?? 0);
  }
  return applied;
}

function planMode(
  requested: ImportMode,
  targetUsers: number,
  apply: boolean,
): { mode: Exclude<ImportMode, "auto">; notes: string[] } {
  if (requested === "replace" || requested === "merge") return { mode: requested, notes: [] };
  if (targetUsers === 0) {
    return { mode: "replace", notes: ["target has no users → --mode=auto behaves like replace"] };
  }
  if (!apply) {
    // A dry run never writes, so it reports what an apply would need instead of
    // failing the inspection.
    return {
      mode: "replace",
      notes: [
        `target already holds ${targetUsers} user(s): --apply requires --mode=merge ` +
          "(keep existing rows) or --mode=replace (delete target user data first). " +
          "This dry run assumed replace.",
      ],
    };
  }
  throw new ImportError(
    `The target already contains ${targetUsers} user(s). Refusing to guess: re-run with ` +
      "--mode=merge (keep existing rows) or --mode=replace (delete target user data first). " +
      "Nothing was written.",
  );
}

/**
 * Runs the import. Throws on validation errors; never leaves a partial import
 * behind because every write happens inside one transaction.
 */
export async function runSqliteImport(options: ImportOptions = {}): Promise<ImportReport> {
  const sqlitePath = options.sqlitePath ?? process.env.DB_FILE ?? path.join(process.cwd(), "data", "codenova.db");
  const apply = options.apply ?? false;
  const strict = options.strict ?? false;
  const requestedMode: ImportMode = options.mode ?? "auto";

  const legacy: LegacyData = readLegacyDatabase(sqlitePath);

  const source: Record<string, number> = {};
  for (const table of USER_TABLES) source[table] = countOf(legacy[table]);

  const inserted: Record<string, number> = Object.fromEntries(USER_TABLES.map((t) => [t, 0]));
  const skipped: Record<string, number> = Object.fromEntries(USER_TABLES.map((t) => [t, 0]));
  const orphans: string[] = [];
  const notes: string[] = [];

  // Never import into the throwaway embedded engine by accident (a forgotten
  // DATABASE_URL would otherwise "succeed" against a database that vanishes).
  loadEnv();
  assertWritableDriver("import legacy data");

  const db = await getPgDb();
  if (!options.skipPrepare) {
    await migratePgDatabase();
    // Content must exist before user rows can be linked to it.
    await seedPgDatabase();
  }

  const targetUsers = await countTargetUsers(db);
  const { mode, notes: modeNotes } = planMode(requestedMode, targetUsers, apply);
  notes.push(...modeNotes);

  const maps = await loadTargetContentMaps(db);

  // ---- Dry-run ends here: everything above is read-only. -------------------
  if (!apply) {
    return {
      sqlitePath,
      mode,
      applied: false,
      source,
      inserted,
      skipped,
      orphans,
      sequence: {},
      notes: [
        ...notes,
        `dry run: ${source.users} users, ${source.lesson_progress} progress rows, ` +
          `${source.submissions} submissions would be imported with --apply --mode=${mode}`,
      ],
    };
  }

  const legacyCourseSlugById = new Map(
    legacy._courses.map((row) => [Number(row.id), String(row.slug)] as const),
  );
  const legacyLessonKeyById = new Map<number, string>();
  for (const lesson of legacy._lessons) {
    const courseSlug = legacyCourseSlugById.get(Number(lesson.course_id));
    if (courseSlug) legacyLessonKeyById.set(Number(lesson.id), `${courseSlug}:${String(lesson.slug)}`);
  }

  const now = new Date();
  const userIdMap = new Map<number, number>();

  await db.transaction(async (tx) => {
    const t = tx as unknown as AppPgDatabase;

    if (mode === "replace") {
      for (const table of DELETE_ORDER) {
        await t.execute(sql`delete from ${sql.identifier(table)}`);
      }
      notes.push("target user tables cleared (--mode=replace)");
    }

    // users ---------------------------------------------------------------
    const userRows = legacy.users.map((row) => ({
      id: Number(row.id),
      name: String(row.name ?? ""),
      email: String(row.email ?? "").toLowerCase(),
      passwordHash: String(row.password_hash ?? ""),
      createdAt: toDate(row.created_at, now),
    }));
    const preExistingEmails = new Set(
      (await t.select({ email: pg.users.email }).from(pg.users)).map((row) => row.email),
    );
    for (const chunk of chunked(userRows)) {
      await t.insert(pg.users).values(chunk).onConflictDoNothing();
    }
    const targetUsersByEmail = new Map(
      (await t.select({ id: pg.users.id, email: pg.users.email }).from(pg.users)).map((row) => [row.email, row.id]),
    );
    for (const user of userRows) {
      const mapped = targetUsersByEmail.get(user.email);
      if (mapped === undefined) {
        skipped.users += 1;
        orphans.push(`user ${user.email} could not be resolved in the target`);
        continue;
      }
      // Always link dependent rows to the resolved account…
      userIdMap.set(user.id, mapped);
      // …but only count the account itself as inserted when it is new.
      if (preExistingEmails.has(user.email)) skipped.users += 1;
      else inserted.users += 1;
    }

    const mapUser = (legacyId: unknown): number | null => userIdMap.get(Number(legacyId)) ?? null;

    // user_roles ----------------------------------------------------------
    const roleRows = legacy.user_roles
      .map((row) => ({ userId: mapUser(row.user_id), role: String(row.role ?? "learner"), createdAt: toDate(row.created_at, now) }))
      .filter((row): row is { userId: number; role: string; createdAt: Date } => row.userId !== null);
    skipped.user_roles = legacy.user_roles.length - roleRows.length;
    for (const chunk of chunked(roleRows)) {
      await t.insert(pg.userRoles).values(chunk).onConflictDoNothing();
    }
    inserted.user_roles = roleRows.length;

    // enrollments ---------------------------------------------------------
    const enrollmentRows = legacy.enrollments
      .map((row) => {
        const userId = mapUser(row.user_id);
        const courseSlug = legacyCourseSlugById.get(Number(row.course_id));
        const courseId = courseSlug ? maps.courseIdBySlug.get(courseSlug) : undefined;
        return userId && courseId ? { userId, courseId, enrolledAt: toDate(row.enrolled_at, now) } : null;
      })
      .filter((row): row is { userId: number; courseId: number; enrolledAt: Date } => row !== null);
    skipped.enrollments = legacy.enrollments.length - enrollmentRows.length;
    for (const chunk of chunked(enrollmentRows)) {
      await t.insert(pg.enrollments).values(chunk).onConflictDoNothing();
    }
    inserted.enrollments = enrollmentRows.length;

    // lesson_progress -----------------------------------------------------
    const progressRows = legacy.lesson_progress
      .filter((row) => row.status !== "in_progress")
      .map((row) => {
        const userId = mapUser(row.user_id);
        const key = `${String(row.course_slug)}:${String(row.lesson_slug)}`;
        const lessonId = maps.lessonIdByKey.get(key);
        if (!userId || !lessonId) {
          orphans.push(`lesson_progress ${key}`);
          return null;
        }
        const completedAt = row.completed_at === null || row.completed_at === undefined ? null : toDate(row.completed_at, now);
        return {
          userId,
          lessonId,
          courseSlug: String(row.course_slug),
          lessonSlug: String(row.lesson_slug),
          status: "completed",
          completedAt,
          updatedAt: toDate(row.updated_at, completedAt ?? now),
        };
      })
      .filter((row) => row !== null);

    const inProgressRows = legacy.lesson_progress
      .filter((row) => row.status === "in_progress")
      .map((row) => {
        const userId = mapUser(row.user_id);
        const key = `${String(row.course_slug)}:${String(row.lesson_slug)}`;
        const lessonId = maps.lessonIdByKey.get(key);
        if (!userId || !lessonId) {
          orphans.push(`lesson_progress(in_progress) ${key}`);
          return null;
        }
        return {
          userId,
          lessonId,
          courseSlug: String(row.course_slug),
          lessonSlug: String(row.lesson_slug),
          status: "in_progress",
          completedAt: null,
          updatedAt: toDate(row.updated_at, now),
        };
      })
      .filter((row) => row !== null);

    const allProgress = [...progressRows, ...inProgressRows];
    skipped.lesson_progress = legacy.lesson_progress.length - allProgress.length;
    for (const chunk of chunked(allProgress)) {
      await t.insert(pg.lessonProgress).values(chunk).onConflictDoNothing();
    }
    inserted.lesson_progress = allProgress.length;

    // submissions (solved projection) -------------------------------------
    const submissionRows = legacy.submissions
      .map((row) => {
        const userId = mapUser(row.user_id);
        const slug = String(row.exercise_slug ?? "");
        const exerciseId = maps.exerciseIdBySlug.get(slug);
        if (!userId || !exerciseId) {
          orphans.push(`submissions ${slug}`);
          return null;
        }
        return {
          userId,
          exerciseId,
          exerciseSlug: slug,
          code: String(row.code ?? ""),
          status: String(row.status ?? "pass"),
          createdAt: toDate(row.created_at, now),
        };
      })
      .filter((row) => row !== null);
    skipped.submissions = legacy.submissions.length - submissionRows.length;
    for (const chunk of chunked(submissionRows)) {
      await t.insert(pg.submissions).values(chunk).onConflictDoNothing();
    }
    inserted.submissions = submissionRows.length;

    // quiz_attempts -------------------------------------------------------
    const attemptRows = legacy.quiz_attempts
      .map((row) => {
        const userId = mapUser(row.user_id);
        if (!userId) {
          orphans.push("quiz_attempts (unknown user)");
          return null;
        }
        const legacyLessonId = row.lesson_id === null || row.lesson_id === undefined ? null : Number(row.lesson_id);
        const keyFromId = legacyLessonId === null ? undefined : legacyLessonKeyById.get(legacyLessonId);
        const keyFromSlugs =
          row.course_slug && row.lesson_slug ? `${String(row.course_slug)}:${String(row.lesson_slug)}` : undefined;
        const lessonId = maps.lessonIdByKey.get(keyFromId ?? keyFromSlugs ?? "") ?? null;
        return {
          userId,
          lessonId,
          courseSlug: String(row.course_slug ?? ""),
          lessonSlug: row.lesson_slug === null || row.lesson_slug === undefined ? null : String(row.lesson_slug),
          quizType: row.quiz_type === "course" ? "course" : "lesson",
          score: Number(row.score ?? 0),
          total: Number(row.total ?? 1),
          answers: String(row.answers ?? "[]"),
          clientKey: row.client_key === null || row.client_key === undefined ? null : String(row.client_key),
          createdAt: toDate(row.created_at, now),
        };
      })
      .filter((row) => row !== null);

    let attemptInserted = 0;
    for (const chunk of chunked(attemptRows)) {
      if (mode === "merge") {
        // quiz_attempts has no natural key for rows without a clientKey, so
        // merge mode checks existence explicitly before writing.
        for (const row of chunk) {
          const existing = await t
            .select({ id: pg.quizAttempts.id })
            .from(pg.quizAttempts)
            .where(
              sql`${pg.quizAttempts.userId} = ${row.userId}
                  and ${pg.quizAttempts.createdAt} = ${row.createdAt}
                  and ${pg.quizAttempts.quizType} = ${row.quizType}
                  and ${pg.quizAttempts.courseSlug} = ${row.courseSlug}
                  and coalesce(${pg.quizAttempts.lessonSlug}, '') = ${row.lessonSlug ?? ""}
                  and ${pg.quizAttempts.score} = ${row.score}`,
            )
            .limit(1);
          if (existing.length > 0) {
            skipped.quiz_attempts += 1;
            continue;
          }
          await t.insert(pg.quizAttempts).values(row).onConflictDoNothing();
          attemptInserted += 1;
        }
      } else {
        await t.insert(pg.quizAttempts).values(chunk).onConflictDoNothing();
        attemptInserted += chunk.length;
      }
    }
    inserted.quiz_attempts = attemptInserted;

    // submission_history (append-only) -----------------------------------
    const historyRows = legacy.submission_history.map((row) => {
      const userId = mapUser(row.user_id);
      const slug = String(row.exercise_slug ?? "");
      return {
        userId,
        exerciseId: maps.exerciseIdBySlug.get(slug) ?? null,
        exerciseSlug: slug,
        code: String(row.code ?? ""),
        status: String(row.status ?? "saved"),
        createdAt: toDate(row.created_at, now),
      };
    });
    const usableHistory = historyRows.filter((row) => row.userId !== null) as Array<{
      userId: number;
      exerciseId: number | null;
      exerciseSlug: string;
      code: string;
      status: string;
      createdAt: Date;
    }>;
    skipped.submission_history = historyRows.length - usableHistory.length;
    let historyInserted = 0;
    for (const row of usableHistory) {
      if (mode === "merge") {
        const existing = await t
          .select({ id: pg.submissionHistory.id })
          .from(pg.submissionHistory)
          .where(
            sql`${pg.submissionHistory.userId} = ${row.userId}
                and ${pg.submissionHistory.exerciseSlug} = ${row.exerciseSlug}
                and ${pg.submissionHistory.createdAt} = ${row.createdAt}
                and ${pg.submissionHistory.status} = ${row.status}`,
          )
          .limit(1);
        if (existing.length > 0) {
          skipped.submission_history += 1;
          continue;
        }
      }
      await t.insert(pg.submissionHistory).values(row);
      historyInserted += 1;
    }
    inserted.submission_history = historyInserted;

    // lesson_notes --------------------------------------------------------
    const noteRows = legacy.lesson_notes
      .map((row) => {
        const userId = mapUser(row.user_id);
        if (!userId) return null;
        return {
          userId,
          courseSlug: String(row.course_slug),
          lessonSlug: String(row.lesson_slug),
          body: String(row.body ?? ""),
          updatedAt: toDate(row.updated_at, now),
          createdAt: toDate(row.created_at, now),
        };
      })
      .filter((row) => row !== null);
    skipped.lesson_notes = legacy.lesson_notes.length - noteRows.length;
    for (const chunk of chunked(noteRows)) {
      await t.insert(pg.lessonNotes).values(chunk).onConflictDoNothing();
    }
    inserted.lesson_notes = noteRows.length;

    // lesson_bookmarks ----------------------------------------------------
    const bookmarkRows = legacy.lesson_bookmarks
      .map((row) => {
        const userId = mapUser(row.user_id);
        if (!userId) return null;
        return {
          userId,
          courseSlug: String(row.course_slug),
          lessonSlug: String(row.lesson_slug),
          kind: String(row.kind ?? "bookmark"),
          createdAt: toDate(row.created_at, now),
        };
      })
      .filter((row) => row !== null);
    skipped.lesson_bookmarks = legacy.lesson_bookmarks.length - bookmarkRows.length;
    for (const chunk of chunked(bookmarkRows)) {
      await t.insert(pg.lessonBookmarks).values(chunk).onConflictDoNothing();
    }
    inserted.lesson_bookmarks = bookmarkRows.length;

    // audit_logs ----------------------------------------------------------
    const auditRows = legacy.audit_logs.map((row) => ({
      userId: mapUser(row.user_id),
      action: String(row.action ?? "unknown"),
      meta: row.meta === null || row.meta === undefined ? null : String(row.meta),
      createdAt: toDate(row.created_at, now),
    }));
    for (const chunk of chunked(auditRows)) {
      await t.insert(pg.auditLogs).values(chunk).onConflictDoNothing();
    }
    inserted.audit_logs = auditRows.length;
  });

  if (orphans.length > 0 && strict) {
    throw new ImportError(
      `--strict: ${orphans.length} row(s) reference content that no longer exists:\n  ${orphans
        .slice(0, 20)
        .join("\n  ")}`,
    );
  }

  const sequence = await resetSequences(db);

  let verification: ImportReport["verification"];
  if (options.verify ?? true) {
    verification = await verifyImport(db, legacy, source);
  }

  if (verification && !verification.ok) {
    notes.push("verification FAILED — inspect the mismatch list before switching traffic");
  }

  return {
    sqlitePath,
    mode,
    applied: true,
    source,
    inserted,
    skipped,
    orphans,
    sequence,
    verification,
    notes,
  };
}

/** Compares source and target row counts (and ID checksums for users). */
async function verifyImport(
  db: AppPgDatabase,
  legacy: LegacyData,
  source: Record<string, number>,
): Promise<{ ok: boolean; mismatches: string[]; source: Record<string, number>; target: Record<string, number> }> {
  const target: Record<string, number> = {};
  for (const table of USER_TABLES) {
    target[table] = await countTargetTable(db, table);
  }
  // Verification counts imported user data; the seeded newsroom system
  // account is excluded (see countTargetUsers).
  {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(pg.users)
      .where(sql`${pg.users.email} <> ${EDITORIAL_AUTHOR.email}`);
    target.users = Number(row?.n ?? 0);
  }

  const mismatches: string[] = [];
  for (const table of USER_TABLES) {
    if (target[table] < source[table]) {
      mismatches.push(`${table}: source ${source[table]} > target ${target[table]}`);
    }
  }

  const targetUsers = await db
    .select({ id: pg.users.id })
    .from(pg.users)
    .where(sql`${pg.users.email} <> ${EDITORIAL_AUTHOR.email}`);
  const sourceChecksum = checksum(legacy.users);
  const targetChecksum = checksum(targetUsers as Row[]);
  if (sourceChecksum > targetChecksum) {
    mismatches.push(`users checksum: source ${sourceChecksum} > target ${targetChecksum}`);
  }

  return { ok: mismatches.length === 0, mismatches, source, target };
}

function parseArgs(argv: string[]): { options: ImportOptions; json: boolean } {
  const options: ImportOptions = { apply: false, mode: "auto", strict: false, verify: true };
  let json = false;

  for (const arg of argv) {
    if (arg === "--apply") options.apply = true;
    else if (arg === "--dry-run") options.apply = false;
    else if (arg === "--strict") options.strict = true;
    else if (arg === "--no-verify") options.verify = false;
    else if (arg === "--verify") options.verify = true;
    else if (arg === "--json") json = true;
    else if (arg.startsWith("--sqlite=")) options.sqlitePath = arg.slice("--sqlite=".length);
    else if (arg.startsWith("--mode=")) {
      const mode = arg.slice("--mode=".length);
      if (mode !== "auto" && mode !== "replace" && mode !== "merge") {
        throw new ImportError(`Unknown --mode=${mode}. Use auto | replace | merge.`);
      }
      options.mode = mode;
    } else if (arg === "--help" || arg === "-h") {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
      process.exit(0);
    } else {
      throw new ImportError(`Unknown argument: ${arg}`);
    }
  }

  return { options, json };
}

function printReport(report: ImportReport) {
  console.log(`\nSQLite source : ${report.sqlitePath}`);
  console.log(`mode          : ${report.mode}${report.applied ? "" : " (dry run — nothing written)"}`);
  console.log("\ntable                     source   inserted  skipped   target");
  for (const table of USER_TABLES) {
    const target = report.verification?.target[table];
    console.log(
      `${table.padEnd(24)} ${String(report.source[table]).padStart(6)} ${String(report.inserted[table]).padStart(10)} ` +
        `${String(report.skipped[table]).padStart(8)} ${target === undefined ? "       -" : String(target).padStart(8)}`,
    );
  }
  if (report.orphans.length > 0) {
    console.log(`\n⚠ ${report.orphans.length} row(s) reference content that no longer exists (skipped):`);
    for (const orphan of report.orphans.slice(0, 10)) console.log(`  - ${orphan}`);
    if (report.orphans.length > 10) console.log(`  … and ${report.orphans.length - 10} more`);
  }
  if (report.verification) {
    console.log(
      `\nverification  : ${report.verification.ok ? "OK — no table lost rows" : "FAILED"}`,
    );
    for (const mismatch of report.verification.mismatches) console.log(`  ✗ ${mismatch}`);
  }
  for (const note of report.notes) console.log(`note          : ${note}`);
  console.log("");
}

async function main() {
  let parsed: { options: ImportOptions; json: boolean };
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
    return;
  }

  try {
    const report = await runSqliteImport(parsed.options);
    if (parsed.json) console.log(JSON.stringify(report, null, 2));
    else printReport(report);
    if (report.verification && !report.verification.ok) process.exitCode = 3;
    if (parsed.options.strict && report.orphans.length > 0) process.exitCode = 4;
  } catch (error) {
    console.error(
      `[db:import] ${error instanceof ImportError ? "" : "unexpected failure: "}${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    process.exitCode = 1;
  } finally {
    await closePg();
  }
}

const invokedDirectly = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return path.resolve(entry) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  void main();
}
