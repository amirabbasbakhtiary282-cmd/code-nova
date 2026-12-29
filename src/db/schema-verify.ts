// Read-only schema verification for PostgreSQL.
//
// `npm run db:status` (diagnostics) and `npm run db:verify` (start-up gate) both
// call `verifySchema`. It answers one question with evidence: "is the schema the
// repository expects actually present and usable right now?"
//
// Rules:
//   • SELECT / to_regclass only — never DDL, DML, migrate or seed;
//   • the expected structure comes from the committed migration journal and the
//     declared constants below, never from what happens to be in the database;
//   • a single missing table/index/constraint fails the check and names it.
//
// The concrete failure this guards against: migration 0010_novaverse was
// committed but never applied to production, so the first NovaVerse page failed
// with PostgreSQL 42P01 «relation "novaverse_profiles" does not exist». Only an
// explicit, list-based check turns that into a failed deploy instead of a
// broken feature.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { AppPgDatabase } from "./pg-types";

export function migrationsFolder(): string {
  return path.join(process.cwd(), "drizzle-pg");
}

export interface MigrationJournalEntry {
  tag: string;
  when: number;
  /** sha256 of the .sql file — the exact value Drizzle stores in `hash`. */
  hash: string;
}

/**
 * Reads the committed Drizzle journal and hashes every migration file the same
 * way `drizzle-orm/migrator` does (`sha256(rawFileContent)`). Used to prove the
 * database applied the *latest* migration, not merely "some" migration.
 */
export function readMigrationJournal(folder = migrationsFolder()): MigrationJournalEntry[] {
  const journalPath = path.join(folder, "meta", "_journal.json");
  const raw = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries?: Array<{ tag?: unknown; when?: unknown }>;
  };
  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  return entries.map((entry) => {
    const tag = typeof entry.tag === "string" ? entry.tag : "";
    if (!tag) throw new Error(`drizzle journal entry without a tag in ${journalPath}`);
    const file = path.join(folder, `${tag}.sql`);
    const content = fs.readFileSync(file, "utf8");
    return {
      tag,
      when: Number(entry.when ?? 0),
      hash: crypto.createHash("sha256").update(content).digest("hex"),
    };
  });
}

/* --------------------------- expected structure --------------------------- */

/** Every table the current migrations create (42 at 0010_novaverse). */
export const EXPECTED_TABLES = [
  "audit_logs",
  "blog_comments",
  "blog_follows",
  "blog_post_likes",
  "blog_posts",
  "blog_profiles",
  "blog_reports",
  "certificates",
  "content_revisions",
  "courses",
  "enrollments",
  "exercises",
  "learning_profiles",
  "lesson_bookmarks",
  "lesson_notes",
  "lesson_progress",
  "lessons",
  "notification_preferences",
  "notifications",
  "novaverse_achievements",
  "novaverse_blocks",
  "novaverse_boss_steps",
  "novaverse_duels",
  "novaverse_friendships",
  "novaverse_inventory",
  "novaverse_league_entries",
  "novaverse_profiles",
  "novaverse_quest_claims",
  "novaverse_reports",
  "novaverse_skills",
  "novaverse_squad_members",
  "novaverse_squads",
  "novaverse_xp_events",
  "project_milestones",
  "projects",
  "push_subscriptions",
  "quiz_attempts",
  "site_settings",
  "submission_history",
  "submissions",
  "user_roles",
  "users",
] as const;

/** The 14 NovaVerse tables added by 0010_novaverse (named explicitly for reports). */
export const NOVAVERSE_TABLES = [
  "novaverse_profiles",
  "novaverse_xp_events",
  "novaverse_skills",
  "novaverse_quest_claims",
  "novaverse_achievements",
  "novaverse_inventory",
  "novaverse_league_entries",
  "novaverse_boss_steps",
  "novaverse_squads",
  "novaverse_squad_members",
  "novaverse_friendships",
  "novaverse_blocks",
  "novaverse_duels",
  "novaverse_reports",
] as const;

/** Indexes whose absence breaks correctness (uniqueness) or hot queries. */
export const REQUIRED_INDEXES = [
  // core
  "users_email_unique",
  "courses_slug_unique",
  "lessons_course_slug_idx",
  "exercises_slug_idx",
  "enrollments_user_course_idx",
  "lesson_progress_user_lesson_idx",
  "submissions_user_exercise_idx",
  "quiz_attempts_user_client_key_idx",
  "lesson_notes_user_lesson_idx",
  "lesson_bookmarks_user_lesson_kind_idx",
  "submission_history_user_exercise_idx",
  "user_roles_user_role_idx",
  "content_revisions_entity_idx",
  "notification_preferences_user_category_idx",
  "push_subscriptions_endpoint_idx",
  "push_subscriptions_user_idx",
  "certificates_code_unique",
  "certificates_user_course_idx",
  "certificates_user_idx",
  "project_milestones_project_idx",
  "projects_user_created_idx",
  "projects_public_idx",
  "courses_search_idx",
  "lessons_search_idx",
  "blog_posts_search_idx",
  "blog_profiles_search_idx",
  // NovaVerse (0010_novaverse)
  "novaverse_xp_events_user_source_idx",
  "novaverse_xp_events_user_created_idx",
  "novaverse_quest_claims_user_quest_period_idx",
  "novaverse_achievements_user_key_idx",
  "novaverse_inventory_user_item_idx",
  "novaverse_skills_user_skill_idx",
  "novaverse_boss_steps_user_step_idx",
  "novaverse_league_entries_user_week_idx",
  "novaverse_league_entries_cohort_idx",
  "novaverse_squads_code_unique",
  "novaverse_squad_members_user_idx",
  "novaverse_friendships_pair_idx",
  "novaverse_blocks_pair_idx",
  "novaverse_duels_challenger_idx",
  "novaverse_duels_opponent_idx",
  "novaverse_reports_target_idx",
] as const;

/** Foreign keys whose absence would let orphan rows exist. */
export const REQUIRED_CONSTRAINTS = [
  "novaverse_profiles_user_id_users_id_fk",
  "novaverse_xp_events_user_id_users_id_fk",
  "novaverse_quest_claims_user_id_users_id_fk",
  "lesson_progress_user_id_users_id_fk",
  "users_pkey",
] as const;

/** Columns `novaverse_profiles` must expose (the ones the app selects). */
export const REQUIRED_PROFILE_COLUMNS = [
  "user_id",
  "xp_total",
  "coins",
  "season_id",
  "share_profile",
  "equipped_title",
  "equipped_frame",
  "created_at",
  "updated_at",
] as const;

/* ------------------------------- verification ------------------------------ */

export interface SchemaCheck {
  id: string;
  label: string;
  ok: boolean;
  /** Exact names of missing structures (empty when ok). */
  missing: string[];
  detail?: string;
}

export interface SchemaVerification {
  ok: boolean;
  checks: SchemaCheck[];
  /** Flat list of every missing item, for one-line log/exit messages. */
  missing: string[];
  migration: {
    applied: number | null;
    expected: number;
    latestExpectedTag: string | null;
    latestAppliedHashMatches: boolean | null;
  };
  tables: string[];
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: unknown })?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

async function listPublicTables(db: AppPgDatabase): Promise<string[]> {
  const rows = rowsOf<{ table_name: string }>(
    await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public'`),
  );
  return rows.map((row) => row.table_name);
}

async function listPublicIndexes(db: AppPgDatabase): Promise<string[]> {
  const rows = rowsOf<{ indexname: string }>(
    await db.execute(sql`select indexname from pg_indexes where schemaname = 'public'`),
  );
  return rows.map((row) => row.indexname);
}

async function listConstraints(db: AppPgDatabase): Promise<string[]> {
  const rows = rowsOf<{ conname: string }>(
    await db.execute(sql`
      select conname from pg_constraint
      where connamespace = (select oid from pg_namespace where nspname = 'public')
    `),
  );
  return rows.map((row) => row.conname);
}

async function listColumns(db: AppPgDatabase, table: string): Promise<string[]> {
  const rows = rowsOf<{ column_name: string }>(
    await db.execute(sql`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = ${table}
    `),
  );
  return rows.map((row) => row.column_name);
}

const diff = (expected: readonly string[], present: readonly string[]): string[] => {
  const found = new Set(present);
  return expected.filter((name) => !found.has(name));
};

/**
 * Verifies the live schema against the committed migrations. Read-only and
 * safe to run on every boot; failures never throw for missing structures (they
 * are reported), but a dead connection or missing journal does throw so the
 * caller can distinguish "schema wrong" from "cannot check".
 */
export async function verifySchema(db: AppPgDatabase, folder = migrationsFolder()): Promise<SchemaVerification> {
  const checks: SchemaCheck[] = [];
  const journal = readMigrationJournal(folder);
  const latest = journal[journal.length - 1] ?? null;

  // 1) Migration bookkeeping -------------------------------------------------
  let applied = 0;
  let latestAppliedHash: string | null = null;
  let bookkeepingOk = true;
  try {
    const rows = rowsOf<{ hash: string; created_at: number | string }>(
      await db.execute(sql`select hash, created_at from drizzle.__drizzle_migrations order by created_at asc, id asc`),
    );
    applied = rows.length;
    latestAppliedHash = rows[rows.length - 1]?.hash ?? null;
  } catch {
    bookkeepingOk = false;
  }

  const hashMatches = latest && latestAppliedHash ? latestAppliedHash === latest.hash : null;
  const migrationMissing: string[] = [];
  if (!bookkeepingOk) migrationMissing.push("drizzle.__drizzle_migrations (bookkeeping table)");
  else if (applied < journal.length) {
    migrationMissing.push(`pending migrations: applied ${applied} of ${journal.length}`);
  }
  if (bookkeepingOk && hashMatches === false) {
    migrationMissing.push(`latest applied migration hash does not match ${latest?.tag ?? "the journal"}`);
  }
  checks.push({
    id: "migrations",
    label: `Drizzle migrations (latest: ${latest?.tag ?? "none"})`,
    ok: migrationMissing.length === 0,
    missing: migrationMissing,
    detail: `${applied} applied / ${journal.length} in drizzle-pg/meta/_journal.json`,
  });

  // 2) Tables ---------------------------------------------------------------
  const tables = await listPublicTables(db);
  const missingTables = diff(EXPECTED_TABLES, tables);
  checks.push({
    id: "tables",
    label: `Tables (${EXPECTED_TABLES.length} expected, ${NOVAVERSE_TABLES.length} NovaVerse)`,
    ok: missingTables.length === 0,
    missing: missingTables,
    detail: `${tables.length} tables present`,
  });

  const missingNovaVerse = diff(NOVAVERSE_TABLES, tables);
  checks.push({
    id: "novaverse-tables",
    label: "NovaVerse tables (migration 0010)",
    ok: missingNovaVerse.length === 0,
    missing: missingNovaVerse,
  });

  // 3) novaverse_profiles is really queryable ------------------------------
  const profileMissing: string[] = [];
  let profileDetail = "";
  if (missingTables.includes("novaverse_profiles")) {
    profileMissing.push("novaverse_profiles");
  } else {
    const columns = await listColumns(db, "novaverse_profiles");
    const missingColumns = diff(REQUIRED_PROFILE_COLUMNS, columns);
    if (missingColumns.length > 0) profileMissing.push(...missingColumns.map((column) => `novaverse_profiles.${column}`));
    try {
      // The exact projection the pages/diagnostics read; LIMIT 0 proves the
      // table and columns resolve without reading (or writing) a single row.
      await db.execute(sql`
        select user_id, xp_total, coins, season_id, share_profile, equipped_title, equipped_frame, created_at, updated_at
        from novaverse_profiles limit 0
      `);
      profileDetail = "select … from novaverse_profiles works";
    } catch (error) {
      profileMissing.push(`query failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  checks.push({
    id: "novaverse-profiles",
    label: "novaverse_profiles queryable",
    ok: profileMissing.length === 0,
    missing: profileMissing,
    detail: profileDetail,
  });

  // 4) Indexes --------------------------------------------------------------
  const indexes = await listPublicIndexes(db);
  const missingIndexes = diff(REQUIRED_INDEXES, indexes);
  checks.push({
    id: "indexes",
    label: `Indexes (${REQUIRED_INDEXES.length} required)`,
    ok: missingIndexes.length === 0,
    missing: missingIndexes,
    detail: `${indexes.length} indexes present`,
  });

  // 5) Constraints ----------------------------------------------------------
  const constraints = await listConstraints(db);
  const missingConstraints = diff(REQUIRED_CONSTRAINTS, constraints);
  checks.push({
    id: "constraints",
    label: `Constraints / foreign keys (${REQUIRED_CONSTRAINTS.length} required)`,
    ok: missingConstraints.length === 0,
    missing: missingConstraints,
    detail: `${constraints.length} constraints present`,
  });

  // 6) Existing CodeNova data paths still resolve ---------------------------
  const coreMissing: string[] = [];
  for (const table of ["users", "courses", "lessons", "exercises", "lesson_progress", "quiz_attempts", "blog_posts"]) {
    if (!tables.includes(table)) {
      coreMissing.push(table);
      continue;
    }
    try {
      await db.execute(sql.raw(`select 1 from "${table}" limit 0`));
    } catch (error) {
      coreMissing.push(`${table} (query failed: ${error instanceof Error ? error.message : String(error)})`);
    }
  }
  checks.push({
    id: "core",
    label: "Core CodeNova tables remain usable",
    ok: coreMissing.length === 0,
    missing: coreMissing,
  });

  const missing = checks.flatMap((check) => check.missing);
  return {
    ok: missing.length === 0,
    checks,
    missing,
    migration: {
      applied: bookkeepingOk ? applied : null,
      expected: journal.length,
      latestExpectedTag: latest?.tag ?? null,
      latestAppliedHashMatches: hashMatches,
    },
    tables,
  };
}

/** Multi-line, credential-free report for CLI prestart/db:verify output. */
export function formatSchemaReport(result: SchemaVerification): string {
  const lines = result.checks.map((check) => {
    const mark = check.ok ? "OK  " : "FAIL";
    const detail = check.detail ? ` — ${check.detail}` : "";
    const missing = check.missing.length > 0 ? `\n       missing: ${check.missing.join(", ")}` : "";
    return `  [${mark}] ${check.label}${detail}${missing}`;
  });
  const header = result.ok
    ? "schema verification: PASSED"
    : `schema verification: FAILED (${result.missing.length} problem${result.missing.length === 1 ? "" : "s"})`;
  return [header, ...lines].join("\n");
}
