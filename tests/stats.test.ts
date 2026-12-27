import { describe, expect, it } from "vitest";
import { lessonsByCourse } from "@/content/courses";
import { computeDashboardStats, getTotalLessonCount } from "@/features/gamification/stats";
import { XP_PER_COURSE_COMPLETED, XP_PER_LESSON, evaluateAchievements, XP_PER_UNIQUE_QUIZ_PASS, XP_PER_EXERCISE } from "@/features/gamification/achievements";
import type { UserProgress } from "@/features/progress/types";

function buildProgress(overrides: Partial<UserProgress> = {}): UserProgress {
  return {
    lessons: {},
    exercises: {},
    learningDays: [],
    ...overrides,
  };
}

describe("computeDashboardStats", () => {
  it("starts at zero with nothing done", () => {
    const stats = computeDashboardStats(buildProgress());
    expect(stats.activity.xp).toBe(0);
    expect(stats.activity.level).toBe(1);
    expect(stats.activity.completionPercent).toBe(0);
    expect(stats.achievements.every((item) => !item.unlocked)).toBe(true);
  });

  it("awards XP for completed lessons and unlocks lesson badges", () => {
    const htmlLessons = lessonsByCourse["html-basics"].map((lesson) => lesson.slug);
    const lessons: UserProgress["lessons"] = {};
    for (const slug of htmlLessons) {
      lessons[`html-basics:${slug}`] = {
        courseSlug: "html-basics",
        lessonSlug: slug,
        completed: true,
        status: "completed",
        completedAt: "2026-12-10T08:00:00.000Z",
        updatedAt: "2026-12-10T08:00:00.000Z",
      };
    }
    const stats = computeDashboardStats(buildProgress({ lessons, learningDays: ["2026-12-10"] }));

    expect(stats.activity.lessonsCompleted).toBe(htmlLessons.length);
    expect(stats.activity.coursesCompleted).toBe(1);
    expect(stats.activity.xp).toBe(htmlLessons.length * XP_PER_LESSON + XP_PER_COURSE_COMPLETED);

    const byId = new Map(stats.achievements.map((item) => [item.id, item]));
    expect(byId.get("first-lesson")?.unlocked).toBe(true);
    expect(byId.get("ten-lessons")?.unlocked).toBe(true);
    expect(byId.get("first-course")?.unlocked).toBe(true);
    expect(byId.get("all-courses")?.unlocked).toBe(false);
  });

  it("counts unique passed quizzes only once (retakes do not farm badges)", () => {
    const attempts: UserProgress["quizAttempts"] = [
      { quizType: "lesson", courseSlug: "css-fundamentals", lessonSlug: "selectors", score: 3, total: 3, percent: 100, passed: true, answers: [], createdAt: "2026-12-10T08:00:00.000Z" },
      { quizType: "lesson", courseSlug: "css-fundamentals", lessonSlug: "selectors", score: 3, total: 3, percent: 100, passed: true, answers: [], createdAt: "2026-12-11T08:00:00.000Z" },
      { quizType: "lesson", courseSlug: "css-fundamentals", lessonSlug: "box-model", score: 3, total: 3, percent: 100, passed: true, answers: [], createdAt: "2026-12-12T08:00:00.000Z" },
    ];
    const stats = computeDashboardStats(buildProgress({ quizAttempts: attempts }));
    expect(stats.activity.quizzesPassed).toBe(2);
    expect(stats.activity.quizzesTaken).toBe(3);
    expect(stats.activity.xp).toBe(2 * XP_PER_UNIQUE_QUIZ_PASS);
  });

  it("counts exercises toward XP", () => {
    const stats = computeDashboardStats(
      buildProgress({
        exercises: {
          "html-basics-what-is-html": { exerciseSlug: "html-basics-what-is-html", completed: true, completedAt: "2026-12-10T08:00:00.000Z" },
          "html-basics-what-is-html-2": { exerciseSlug: "html-basics-what-is-html-2", completed: true, completedAt: "2026-12-10T09:00:00.000Z" },
        },
      }),
    );
    expect(stats.activity.exercisesCompleted).toBe(2);
    expect(stats.activity.xp).toBe(2 * XP_PER_EXERCISE);
  });

  it("exposes the true total lesson count of the catalog", () => {
    expect(getTotalLessonCount()).toBeGreaterThanOrEqual(50);
    expect(computeDashboardStats(buildProgress()).activity.totalLessons).toBe(getTotalLessonCount());
  });
});
