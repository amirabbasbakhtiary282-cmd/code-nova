// Structural checks for the PostgreSQL migration.
//
// These assertions are what make "the schema is really there" verifiable
// without a database server: the tests run drizzle-pg/0000_init.sql against the
// embedded PostgreSQL engine and inspect information_schema afterwards.
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getPgDb } from "@/db/pg";
import type { AppPgDatabase } from "@/db/pg-types";

let db: AppPgDatabase;

async function query<T extends Record<string, unknown>>(statement: ReturnType<typeof sql>): Promise<T[]> {
  const result = await db.execute<T>(statement);
  return ((result as unknown as { rows?: T[] }).rows ?? []) as T[];
}

beforeAll(async () => {
  // getPgDb() applies every pending migration (DB_AUTO_MIGRATE=true in tests).
  db = await getPgDb();
});

describe("postgres schema", () => {
  it("creates all 42 tables from the repository model", async () => {
    const rows = await query<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public'
      order by table_name
    `);
    expect(rows.map((row) => row.table_name)).toEqual([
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
    ]);
  });

  it("keeps the unique indexes the repositories rely on for upserts", async () => {
    const rows = await query<{ indexname: string }>(sql`
      select indexname from pg_indexes where schemaname = 'public' order by indexname
    `);
    const names = rows.map((row) => row.indexname);
    for (const required of [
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
      // NovaVerse: the ledger is the XP source of truth, so its uniqueness is
      // load-bearing (double-award protection), not merely an optimisation.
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
    ]) {
      expect(names, `missing index ${required}`).toContain(required);
    }
  });

  it("uses timestamptz and identity columns", async () => {
    const rows = await query<{ column_name: string; data_type: string; column_default: string | null; is_identity: string }>(sql`
      select column_name, data_type, column_default, is_identity
      from information_schema.columns
      where table_schema = 'public' and table_name = 'users'
    `);
    const id = rows.find((row) => row.column_name === "id");
    const createdAt = rows.find((row) => row.column_name === "created_at");
    expect(id?.data_type).toBe("integer");
    expect(id?.is_identity).toBe("YES");
    expect(createdAt?.data_type).toBe("timestamp with time zone");
    expect(createdAt?.column_default).toContain("now()");
  });

  it("cascades deletes from users to progress and set-nulls audit rows", async () => {
    const [user] = await db.execute<{ id: number }>(sql`
      insert into users (name, email, password_hash)
      values ('cascade', ${`cascade-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`}, 'x')
      returning id
    `).then((result) => (result as unknown as { rows: Array<{ id: number }> }).rows);

    const [course] = await query<{ id: number }>(sql`select id from courses where slug = 'js-intro'`);
    const [lesson] = await query<{ id: number }>(
      sql`select id from lessons where course_id = ${course.id} order by order_index limit 1`,
    );
    await query(sql`
      insert into lesson_progress (user_id, lesson_id, course_slug, lesson_slug)
      values (${user.id}, ${lesson.id}, 'js-intro', 'smoke')
    `);
    await query(sql`insert into audit_logs (user_id, action) values (${user.id}, 'smoke')`);

    await query(sql`delete from users where id = ${user.id}`);

    const progress = await query<{ count: number }>(
      sql`select count(*)::int as count from lesson_progress where user_id = ${user.id}`,
    );
    const audit = await query<{ user_id: number | null }>(
      sql`select user_id from audit_logs where action = 'smoke' order by id desc limit 1`,
    );
    expect(progress[0].count).toBe(0);
    expect(audit[0].user_id).toBeNull();
  });

  it("allows many NULL client keys but only one row per key (SQLite parity)", async () => {
    // Unique email: the same suite must be re-runnable against a shared CI database.
    const [user] = await query<{ id: number }>(sql`
      insert into users (name, email, password_hash)
      values ('attempts', ${`attempts-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`}, 'x')
      returning id
    `);

    for (let i = 0; i < 3; i += 1) {
      await query(sql`
        insert into quiz_attempts (user_id, course_slug, quiz_type, score, total)
        values (${user.id}, 'js-intro', 'lesson', 1, 3)
      `);
    }
    await query(sql`
      insert into quiz_attempts (user_id, course_slug, quiz_type, score, total, client_key)
      values (${user.id}, 'js-intro', 'lesson', 2, 3, 'dup-key')
    `);
    await expect(
      query(sql`
        insert into quiz_attempts (user_id, course_slug, quiz_type, score, total, client_key)
        values (${user.id}, 'js-intro', 'lesson', 3, 3, 'dup-key')
      `),
    ).rejects.toThrow();

    const rows = await query<{ count: number }>(
      sql`select count(*)::int as count from quiz_attempts where user_id = ${user.id}`,
    );
    expect(rows[0].count).toBe(4);
  });

  it("records applied migrations in drizzle.__drizzle_migrations", async () => {
    const rows = await query<{ count: number }>(
      sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
    );
    // 0000_init … 0009 + 0010_novaverse
    expect(rows[0].count).toBeGreaterThanOrEqual(11);
  });

  it("cascades NovaVerse rows when a user is deleted", async () => {
    const [user] = await query<{ id: number }>(sql`
      insert into users (name, email, password_hash)
      values ('nova-cascade', ${`nova-cascade-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`}, 'x')
      returning id
    `);
    await query(sql`insert into novaverse_profiles (user_id, season_id) values (${user.id}, 's1')`);
    await query(sql`
      insert into novaverse_xp_events (user_id, source, source_key, xp, coins)
      values (${user.id}, 'lesson', 'cascade-smoke', 10, 1)
    `);
    await query(sql`
      insert into novaverse_quest_claims (user_id, quest_key, period_key, xp_awarded, coins_awarded)
      values (${user.id}, 'daily-lesson', '2026-01-01', 10, 1)
    `);

    await query(sql`delete from users where id = ${user.id}`);

    const profiles = await query<{ count: number }>(
      sql`select count(*)::int as count from novaverse_profiles where user_id = ${user.id}`,
    );
    const events = await query<{ count: number }>(
      sql`select count(*)::int as count from novaverse_xp_events where user_id = ${user.id}`,
    );
    const claims = await query<{ count: number }>(
      sql`select count(*)::int as count from novaverse_quest_claims where user_id = ${user.id}`,
    );
    expect(profiles[0].count).toBe(0);
    expect(events[0].count).toBe(0);
    expect(claims[0].count).toBe(0);
  });

  it("rejects a second XP row for the same (user, source, source_key)", async () => {
    const [user] = await query<{ id: number }>(sql`
      insert into users (name, email, password_hash)
      values ('nova-ledger', ${`nova-ledger-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`}, 'x')
      returning id
    `);
    await query(sql`
      insert into novaverse_xp_events (user_id, source, source_key, xp, coins)
      values (${user.id}, 'exercise', 'dup-step', 25, 5)
    `);
    await expect(
      query(sql`
        insert into novaverse_xp_events (user_id, source, source_key, xp, coins)
        values (${user.id}, 'exercise', 'dup-step', 25, 5)
      `),
    ).rejects.toThrow();
    await query(sql`delete from users where id = ${user.id}`);
  });

  it("dropped the legacy global client_key index", async () => {
    const rows = await query<{ indexname: string }>(sql`
      select indexname from pg_indexes
      where schemaname = 'public' and tablename = 'quiz_attempts' order by indexname
    `);
    const names = rows.map((row) => row.indexname);
    expect(names).not.toContain("quiz_attempts_client_key_idx");
    expect(names).toContain("quiz_attempts_user_client_key_idx");
  });
});
