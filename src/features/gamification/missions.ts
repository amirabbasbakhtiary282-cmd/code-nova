// Daily missions — deterministic, evidence-backed goals computed from the
// same stored progress that powers XP/badges. A mission only completes when
// the underlying activity actually happened today (local time), so the
// dashboard never shows fake progress or awards anything twice: XP still
// comes exclusively from the achievement engine; missions are guidance.
import { localDayISO } from "@/lib/dates";
import type { UserProgress } from "@/features/progress/types";

export type MissionKind = "study" | "lesson" | "exercise" | "quiz" | "note";

export interface DailyMission {
  id: string;
  kind: MissionKind;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  percent: number;
  href: string;
  cta: string;
}

export interface DailyMissionsResult {
  /** Mission date (local YYYY-MM-DD) the counts belong to. */
  dateISO: string;
  missions: DailyMission[];
  completedCount: number;
  /** First incomplete mission in priority order — the dashboard's recommendation. */
  recommended: DailyMission | null;
}

function sameLocalDay(iso: string | undefined, dayISO: string): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && localDayISO(date) === dayISO;
}

export interface BuildDailyMissionsOptions {
  /** Where the lesson mission should send the learner (resume target). */
  nextLessonHref?: string;
}

/**
 * Build today's missions from stored progress. `now` is injectable so the
 * rules are unit-testable without touching the system clock.
 */
export function buildDailyMissions(
  progress: UserProgress,
  now: Date = new Date(),
  options: BuildDailyMissionsOptions = {},
): DailyMissionsResult {
  const dateISO = localDayISO(now);
  const lessonsToday = Object.values(progress.lessons ?? {}).filter(
    (item) => item?.completed && sameLocalDay(item.completedAt ?? item.updatedAt, dateISO),
  ).length;
  const exercisesToday = Object.values(progress.exercises ?? {}).filter(
    (item) => item?.completed && sameLocalDay(item.completedAt, dateISO),
  ).length;
  const quizzesPassedToday = (progress.quizAttempts ?? []).filter(
    (attempt) => attempt.passed && sameLocalDay(attempt.createdAt, dateISO),
  ).length;
  const studiedToday = (progress.learningDays ?? []).includes(dateISO) ? 1 : 0;
  const notesToday = (progress.notes ?? []).filter((note) => sameLocalDay(note.updatedAt, dateISO)).length;
  const bookmarksToday = (progress.bookmarks ?? []).filter((item) => sameLocalDay(item.createdAt, dateISO)).length;

  const raw: Array<Omit<DailyMission, "completed" | "percent">> = [
    {
      id: "study-today",
      kind: "study",
      title: "حضور امروز در مسیر یادگیری",
      description: "با هر فعالیت واقعی امروز، زنجیرهٔ روزهای پیوسته‌ات زنده می‌ماند.",
      current: studiedToday,
      target: 1,
      href: options.nextLessonHref ?? "/courses",
      cta: "ادامه یادگیری",
    },
    {
      id: "lesson-today",
      kind: "lesson",
      title: "یک درس را کامل کن",
      description: "تمام کردن یک درس یعنی یک قدم واقعی رو به جلو در مسیر دوره.",
      current: lessonsToday,
      target: 1,
      href: options.nextLessonHref ?? "/courses",
      cta: "رفتن به درس بعدی",
    },
    {
      id: "exercise-today",
      kind: "exercise",
      title: "یک تمرین را حل کن",
      description: "دانسته‌ات را با کد واقعی ثابت کن؛ تمرین‌های آزمایشگاه همین حالا آماده‌اند.",
      current: exercisesToday,
      target: 1,
      href: "/exercises",
      cta: "دیدن تمرین‌ها",
    },
    {
      id: "quiz-today",
      kind: "quiz",
      title: "در یک آزمون قبول شو",
      description: "آزمون‌های انتهای هر درس، فهمت را می‌سنجند — قبولی امروز یعنی یک قدم جلوتر.",
      current: quizzesPassedToday,
      target: 1,
      href: "/courses",
      cta: "انتخاب آزمون",
    },
    {
      id: "note-today",
      kind: "note",
      title: "یادداشت یا نشانه بگذار",
      description: "یک نکتهٔ مهم را یادداشت کن یا درس را برای مرور بعدی نشانه‌گذاری کن.",
      current: Math.min(1, notesToday + bookmarksToday),
      target: 1,
      href: "/profile",
      cta: "مشاهده یادداشت‌ها",
    },
  ];

  const missions: DailyMission[] = raw.map((mission) => ({
    ...mission,
    completed: mission.current >= mission.target,
    percent: mission.target === 0 ? 100 : Math.min(100, Math.round((mission.current / mission.target) * 100)),
  }));

  return {
    dateISO,
    missions,
    completedCount: missions.filter((mission) => mission.completed).length,
    recommended: missions.find((mission) => !mission.completed) ?? null,
  };
}

/* ------------------------- last-7-days rhythm ------------------------- */

export interface LearningDaySlot {
  dateISO: string;
  /** Persian short weekday label (e.g. «شنبه») from the fa-IR locale. */
  weekday: string;
  studied: boolean;
  isToday: boolean;
}

/**
 * The last seven local days (oldest → today) and whether each was a
 * learning day. Used by the profile rhythm strip; pure and clock-injectable.
 */
export function getLastSevenLearningDays(progress: UserProgress, now: Date = new Date()): LearningDaySlot[] {
  const studied = new Set(progress.learningDays ?? []);
  const todayISO = localDayISO(now);
  const slots: LearningDaySlot[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const cursor = new Date(now);
    cursor.setHours(12, 0, 0, 0);
    cursor.setDate(cursor.getDate() - offset);
    const dateISO = localDayISO(cursor);
    slots.push({
      dateISO,
      weekday: cursor.toLocaleDateString("fa-IR", { weekday: "short" }),
      studied: studied.has(dateISO),
      isToday: dateISO === todayISO,
    });
  }
  return slots;
}

/* ----------------------- exercise suggestions ----------------------- */

export interface ExerciseSuggestionInput {
  slug: string;
  title: string;
  courseSlug: string;
  lessonSlug: string;
  runnerAvailable: boolean;
  difficulty: "easy" | "challenge";
}

/**
 * Rank incomplete exercises for the dashboard. Deterministic evidence-based
 * order: the learner's focus course (next path step) first, then exercises
 * attached to lessons already opened, then courses with a failed quiz
 * attempt (targeted practice), then runnable/easier exercises. Catalog
 * order breaks ties, so results are stable between renders.
 */
export function rankExerciseSuggestions<T extends ExerciseSuggestionInput>(
  exercises: readonly T[],
  progress: UserProgress,
  focusCourseSlug?: string | null,
  limit = 4,
): T[] {
  const lessons = progress.lessons ?? {};
  const failedCourses = new Set<string>();
  const failedLessons = new Set<string>();
  for (const attempt of progress.quizAttempts ?? []) {
    if (attempt.passed) continue;
    failedCourses.add(attempt.courseSlug);
    if (attempt.lessonSlug) failedLessons.add(`${attempt.courseSlug}:${attempt.lessonSlug}`);
  }

  return exercises
    .map((exercise, index) => {
      const lessonKey = `${exercise.courseSlug}:${exercise.lessonSlug}`;
      const lessonProgress = lessons[lessonKey];
      let score = 0;
      if (focusCourseSlug && exercise.courseSlug === focusCourseSlug) score += 50;
      if (lessonProgress && !lessonProgress.completed) score += 30;
      if (failedLessons.has(lessonKey)) score += 20;
      else if (failedCourses.has(exercise.courseSlug)) score += 10;
      if (exercise.runnerAvailable) score += 5;
      if (exercise.difficulty === "easy") score += 2;
      return { exercise, index, score };
    })
    .filter(({ exercise }) => !progress.exercises?.[exercise.slug]?.completed)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map(({ exercise }) => exercise);
}
