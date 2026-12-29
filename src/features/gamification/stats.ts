// Computes the motivation picture (XP, level, streak, badges, completion) from
// the local progress mirror, which for logged-in users is kept in sync with
// the database. Counting only stored activity keeps badges honest.
import { lessonsByCourse } from "@/content/courses";
import { calcStreak } from "@/lib/streak";
import { levelFromXp, xpIntoLevel } from "./level";
import type { UserProgress } from "@/features/progress/types";
import {
  XP_PER_COURSE_COMPLETED,
  XP_PER_EXERCISE,
  XP_PER_LESSON,
  XP_PER_UNIQUE_QUIZ_PASS,
  evaluateAchievements,
  type ActivityStats,
  type AchievementStatus,
} from "./achievements";

export interface CourseCompletionSummary {
  courseSlug: string;
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

export interface DashboardStats {
  activity: ActivityStats;
  courses: CourseCompletionSummary[];
  /** Latest activity first; drives «ادامه یادگیری». */
  continueLearning: Array<{ courseSlug: string; lessonSlug: string; updatedAt: string; status: "in_progress" | "completed" }>;
  achievements: AchievementStatus[];
  quizzesPassedCount: number;
  recentAttempts: NonNullable<UserProgress["quizAttempts"]>;
  totalNotes: number;
  totalBookmarks: number;
  totalFavorites: number;
}

const sortedCourseSlugs = Object.keys(lessonsByCourse);
const totalLessonCount = sortedCourseSlugs.reduce((sum, slug) => sum + lessonsByCourse[slug as keyof typeof lessonsByCourse].length, 0);

function attemptsKey(attempt: { quizType: string; courseSlug: string; lessonSlug?: string }): string {
  return `${attempt.quizType}:${attempt.courseSlug}:${attempt.lessonSlug ?? ""}`;
}

export function getTotalLessonCount(): number {
  return totalLessonCount;
}

export function computeDashboardStats(progress: UserProgress): DashboardStats {
  const lessons = progress.lessons ?? {};
  const exercises = progress.exercises ?? {};
  const attempts = progress.quizAttempts ?? [];
  const notes = progress.notes ?? [];
  const bookmarks = progress.bookmarks ?? [];

  let completedLessons = 0;
  for (const slug of sortedCourseSlugs) {
    const lessonList = lessonsByCourse[slug as keyof typeof lessonsByCourse];
    for (const lesson of lessonList) {
      if (lessons[`${slug}:${lesson.slug}`]?.completed) completedLessons += 1;
    }
  }

  const exercisesCompleted = Object.values(exercises).filter((item) => item?.completed).length;

  // Unique quizzes passed (one badge unit each), regardless of retakes.
  const passedKeys = new Set<string>();
  for (const attempt of attempts) {
    if (attempt.passed) passedKeys.add(attemptsKey(attempt));
  }
  const quizzesPassed = passedKeys.size;
  const quizzesTaken = attempts.length;

  const courses: CourseCompletionSummary[] = sortedCourseSlugs.map((courseSlug) => {
    const lessonList = lessonsByCourse[courseSlug as keyof typeof lessonsByCourse];
    const completed = lessonList.filter((lesson) => lessons[`${courseSlug}:${lesson.slug}`]?.completed).length;
    const total = lessonList.length;
    return {
      courseSlug,
      completedLessons: completed,
      totalLessons: total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    };
  });
  const coursesCompleted = courses.filter((course) => course.totalLessons > 0 && course.percent === 100).length;

  const streak = calcStreak(progress.learningDays ?? []);
  const notesWritten = notes.length;

  const xp =
    completedLessons * XP_PER_LESSON +
    exercisesCompleted * XP_PER_EXERCISE +
    quizzesPassed * XP_PER_UNIQUE_QUIZ_PASS +
    coursesCompleted * XP_PER_COURSE_COMPLETED;

  // Same curve as the server-side NovaVerse ledger (see ./level.ts).
  const level = levelFromXp(xp);
  const xpInto = xpIntoLevel(xp);

  const activity: ActivityStats = {
    lessonsCompleted: completedLessons,
    exercisesCompleted,
    quizzesPassed,
    quizzesTaken,
    coursesCompleted,
    currentStreak: streak,
    notesWritten,
    bookmarksSaved: bookmarks.length,
    xp,
    level,
    xpIntoLevel: xpInto,
    totalLessons: totalLessonCount,
    completionPercent: totalLessonCount === 0 ? 0 : Math.round((completedLessons / totalLessonCount) * 100),
  };

  const continueLearning = Object.values(lessons)
    .filter((item): item is typeof item & { updatedAt: string } => Boolean(item?.updatedAt))
    .map((item) => ({
      courseSlug: item.courseSlug,
      lessonSlug: item.lessonSlug,
      updatedAt: item.updatedAt,
      status: (item.completed ? "completed" : "in_progress") as "in_progress" | "completed",
    }))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 5);

  const recentAttempts = [...attempts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 5);

  return {
    activity,
    courses,
    continueLearning,
    achievements: evaluateAchievements(activity),
    quizzesPassedCount: quizzesPassed,
    recentAttempts,
    totalNotes: notes.length,
    totalBookmarks: bookmarks.filter((item) => item.kind === "bookmark").length,
    totalFavorites: bookmarks.filter((item) => item.kind === "favorite").length,
  };
}
