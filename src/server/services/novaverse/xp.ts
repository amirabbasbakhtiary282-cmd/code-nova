// Server-side XP engine.
//
// The ONLY way XP enters NovaVerse is this module writing rows into
// novaverse_xp_events. Two invariants make it safe:
//
//  1. Rewards are derived from the DATABASE truth (lesson_progress,
//     submissions, quiz_attempts) — never from anything the browser sends.
//     `syncVerifiedProgress` is idempotent: the unique
//     (user, source, sourceKey) index means running it on every page load (or
//     a hundred times in parallel) can never pay the same lesson twice.
//  2. Already-earned progress is never re-priced. A learner who finished 40
//     lessons before NovaVerse existed gets exactly the same XP the dashboard
//     always showed, back-dated to the real completion timestamps, and is NOT
//     subjected to today's daily cap (that would silently delete their XP).
import { courses } from "@/content/courses/courses";
import { lessonExercises } from "@/content/courses";
import { computeDashboardStats } from "@/features/gamification/stats";
import { DAILY_COIN_CAP, DAILY_XP_CAP, NOVAVERSE_TIMEZONE, REWARDS, SKILL_XP } from "@/features/novaverse/config";
import { dayPeriod } from "@/features/novaverse/period";
import { skillForCourse } from "@/features/novaverse/skills";
import type { AppRepositories, NovaVerseXpEventInput } from "@/server/repositories";

const courseSlugs = new Set(courses.map((course) => course.slug));
const courseByExerciseSlug = new Map(lessonExercises.map((exercise) => [exercise.slug, exercise.courseSlug]));

export function courseForExercise(exerciseSlug: string): string | null {
  const direct = courseByExerciseSlug.get(exerciseSlug);
  if (direct) return direct;
  // Fallback for exercises created by the admin content studio: the slug
  // convention is `${courseSlug}-${lessonSlug}`, so match the longest known
  // course prefix instead of guessing.
  let match: string | null = null;
  for (const slug of courseSlugs) {
    if (exerciseSlug.startsWith(`${slug}-`) && (!match || slug.length > match.length)) match = slug;
  }
  return match;
}

export interface SyncSyncResult {
  awardedXp: number;
  awardedCoins: number;
  newEvents: number;
  clampedByCap: boolean;
}

/**
 * Projects verified progress into the ledger. Historical completions keep
 * their original date and bypass the daily cap (they already happened);
 * anything completed today is capped like any other activity.
 */
export async function syncVerifiedProgress(
  repos: AppRepositories,
  userId: number,
  now: Date = new Date(),
  timeZone?: string,
): Promise<SyncSyncResult> {
  const snapshot = await repos.progress.getSnapshot(userId);
  const stats = computeDashboardStats(snapshot);
  const tz = timeZone ?? NOVAVERSE_TIMEZONE;
  const today = dayPeriod(now, tz);

  const events: NovaVerseXpEventInput[] = [];

  for (const lesson of Object.values(snapshot.lessons ?? {})) {
    if (!lesson?.completed) continue;
    const courseSlug = lesson.courseSlug;
    events.push({
      source: "lesson",
      sourceKey: `${courseSlug}:${lesson.lessonSlug}`,
      xp: REWARDS.lesson.xp,
      coins: REWARDS.lesson.coins,
      skillKey: skillForCourse(courseSlug)?.key ?? null,
      skillXp: SKILL_XP.lesson,
      createdAt: parseTimestamp(lesson.completedAt ?? lesson.updatedAt) ?? now,
    });
  }

  for (const [slug, exercise] of Object.entries(snapshot.exercises ?? {})) {
    if (!exercise?.completed) continue;
    const courseSlug = courseForExercise(slug);
    events.push({
      source: "exercise",
      sourceKey: slug,
      xp: REWARDS.exercise.xp,
      coins: REWARDS.exercise.coins,
      skillKey: courseSlug ? skillForCourse(courseSlug)?.key ?? null : null,
      skillXp: SKILL_XP.exercise,
      createdAt: parseTimestamp(exercise.completedAt) ?? now,
    });
  }

  const passedQuizzes = new Set<string>();
  for (const attempt of snapshot.quizAttempts ?? []) {
    if (!attempt.passed) continue;
    const key = `${attempt.quizType}:${attempt.courseSlug}:${attempt.lessonSlug ?? ""}`;
    if (passedQuizzes.has(key)) continue;
    passedQuizzes.add(key);
    events.push({
      source: "quiz",
      sourceKey: key,
      xp: REWARDS.quiz.xp,
      coins: REWARDS.quiz.coins,
      skillKey: skillForCourse(attempt.courseSlug)?.key ?? null,
      skillXp: SKILL_XP.quiz,
      createdAt: parseTimestamp(attempt.createdAt) ?? now,
    });
  }

  for (const course of stats.courses) {
    if (course.totalLessons === 0 || course.percent < 100) continue;
    const completions = Object.values(snapshot.lessons ?? {})
      .filter((lesson) => lesson.courseSlug === course.courseSlug && lesson.completed)
      .map((lesson) => parseTimestamp(lesson.completedAt ?? lesson.updatedAt))
      .filter((date): date is Date => date !== null);
    const completedAt = completions.length
      ? new Date(Math.max(...completions.map((date) => date.getTime())))
      : now;
    events.push({
      source: "course",
      sourceKey: course.courseSlug,
      xp: REWARDS.course.xp,
      coins: REWARDS.course.coins,
      skillKey: skillForCourse(course.courseSlug)?.key ?? null,
      skillXp: 0,
      createdAt: completedAt,
    });
  }

  if (events.length === 0) {
    return { awardedXp: 0, awardedCoins: 0, newEvents: 0, clampedByCap: false };
  }

  const historical = events.filter((event) => (event.createdAt ?? now).getTime() < today.start.getTime());
  const current = events.filter((event) => (event.createdAt ?? now).getTime() >= today.start.getTime());

  let awardedXp = 0;
  let awardedCoins = 0;
  let newEvents = 0;
  let clampedByCap = false;

  // Historical backfill: no daily ceiling (the activity already happened, on
  // its real date); duplicates are still rejected by the unique index.
  if (historical.length > 0) {
    const result = await repos.novaverse.awardXp(userId, historical, {
      dayStart: today.start,
      maxXp: Number.MAX_SAFE_INTEGER,
      maxCoins: Number.MAX_SAFE_INTEGER,
    });
    awardedXp += result.awardedXp;
    awardedCoins += result.awardedCoins;
    newEvents += result.newEvents;
  }
  if (current.length > 0) {
    const result = await repos.novaverse.awardXp(userId, current, {
      dayStart: today.start,
      maxXp: DAILY_XP_CAP,
      maxCoins: DAILY_COIN_CAP,
    });
    awardedXp += result.awardedXp;
    awardedCoins += result.awardedCoins;
    newEvents += result.newEvents;
    clampedByCap = result.clampedByCap;
  }

  return { awardedXp, awardedCoins, newEvents, clampedByCap };
}

function parseTimestamp(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/**
 * Award a bonus event (quest / boss / duel / season). Idempotent by
 * (source, sourceKey); the daily cap still applies because these are earned
 * now, not in the past.
 */
export async function awardBonus(
  repos: AppRepositories,
  userId: number,
  input: {
    source: "quest" | "boss_step" | "boss" | "duel" | "season";
    sourceKey: string;
    xp: number;
    coins: number;
    skillKey?: string | null;
    skillXp?: number;
    now?: Date;
    timeZone?: string;
  },
): Promise<{ awardedXp: number; awardedCoins: number; newEvents: number; clampedByCap: boolean }> {
  const now = input.now ?? new Date();
  const tz = input.timeZone ?? NOVAVERSE_TIMEZONE;
  const today = dayPeriod(now, tz);
  const result = await repos.novaverse.awardXp(
    userId,
    [
      {
        source: input.source,
        sourceKey: input.sourceKey,
        xp: Math.max(0, Math.round(input.xp)),
        coins: Math.max(0, Math.round(input.coins)),
        skillKey: input.skillKey ?? null,
        skillXp: Math.max(0, Math.round(input.skillXp ?? 0)),
        createdAt: now,
      },
    ],
    { dayStart: today.start, maxXp: DAILY_XP_CAP, maxCoins: DAILY_COIN_CAP },
  );
  return {
    awardedXp: result.awardedXp,
    awardedCoins: result.awardedCoins,
    newEvents: result.newEvents,
    clampedByCap: result.clampedByCap,
  };
}
