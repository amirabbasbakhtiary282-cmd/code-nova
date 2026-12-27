// Achievement (badge) catalog — real thresholds computed from stored activity.
// Deliberately count-based and verifiable: no XP for trivial actions like
// opening a page. Shared by the dashboard (display) and stats-service (compute).
export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  /** How many units of `stat` are needed to unlock. */
  target: number;
  stat:
    | "lessonsCompleted"
    | "exercisesCompleted"
    | "quizzesPassed" // unique quizzes with at least one passing attempt
    | "quizzesTaken"
    | "coursesCompleted" // courses with 100% lessons completed
    | "currentStreak" // consecutive learning days
    | "notesWritten";
}

export const XP_PER_LESSON = 20;
export const XP_PER_EXERCISE = 25;
export const XP_PER_UNIQUE_QUIZ_PASS = 30;
export const XP_PER_COURSE_COMPLETED = 100;
export const XP_PER_LEVEL = 250;

export interface ActivityStats {
  lessonsCompleted: number;
  exercisesCompleted: number;
  quizzesPassed: number;
  quizzesTaken: number;
  coursesCompleted: number;
  currentStreak: number;
  notesWritten: number;
  bookmarksSaved: number;
  xp: number;
  level: number;
  xpIntoLevel: number;
  totalLessons: number;
  completionPercent: number;
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  { id: "first-lesson", title: "آغازگر", description: "اولین درس را کامل کن", target: 1, stat: "lessonsCompleted" },
  { id: "ten-lessons", title: "پیشگام", description: "۱۰ درس کامل کن", target: 10, stat: "lessonsCompleted" },
  { id: "thirty-lessons", title: "سخت‌کوش", description: "۳۰ درس کامل کن", target: 30, stat: "lessonsCompleted" },
  { id: "sixty-lessons", title: "استاد درس‌ها", description: "۶۰ درس کامل کن", target: 60, stat: "lessonsCompleted" },
  { id: "first-exercise", title: "کدنویس تازه‌کار", description: "اولین تمرین را حل کن", target: 1, stat: "exercisesCompleted" },
  { id: "ten-exercises", title: "حل‌کننده", description: "۱۰ تمرین حل کن", target: 10, stat: "exercisesCompleted" },
  { id: "thirty-exercises", title: "استاد تمرین", description: "۳۰ تمرین حل کن", target: 30, stat: "exercisesCompleted" },
  { id: "first-quiz-pass", title: "قبولی", description: "در اولین آزمون پذیرفته شو", target: 1, stat: "quizzesPassed" },
  { id: "ten-quiz-passes", title: "تیزذهن", description: "۱۰ آزمون متفاوت را با موفقیت پشت سر بگذار", target: 10, stat: "quizzesPassed" },
  { id: "thirty-quiz-passes", title: "دایرةالمعارف", description: "۳۰ آزمون متفاوت را بگذران", target: 30, stat: "quizzesPassed" },
  { id: "first-course", title: "فاتح دوره", description: "اولین دوره را ۱۰۰٪ کامل کن", target: 1, stat: "coursesCompleted" },
  { id: "three-courses", title: "کاوشگر", description: "۳ دوره را کامل کن", target: 3, stat: "coursesCompleted" },
  { id: "all-courses", title: "استاد کدنوا", description: "همه ۱۰ دوره را کامل کن", target: 10, stat: "coursesCompleted" },
  { id: "streak-3", title: "استمرار ۳ روزه", description: "۳ روز پیاپی مطالعه کن", target: 3, stat: "currentStreak" },
  { id: "streak-7", title: "هفته طلایی", description: "۷ روز پیاپی مطالعه کن", target: 7, stat: "currentStreak" },
  { id: "streak-30", title: "انضباط آهنین", description: "۳۰ روز پیاپی مطالعه کن", target: 30, stat: "currentStreak" },
  { id: "first-note", title: "یادداشت‌بردار", description: "اولین یادداشت شخصی را ذخیره کن", target: 1, stat: "notesWritten" },
  { id: "ten-notes", title: "معماری دانش", description: "۱۰ یادداشت شخصی ذخیره کن", target: 10, stat: "notesWritten" },
];

export interface AchievementStatus extends AchievementDefinition {
  current: number;
  unlocked: boolean;
  /** 0..100 */
  progressPercent: number;
}

export function evaluateAchievements(stats: ActivityStats): AchievementStatus[] {
  return ACHIEVEMENTS.map((achievement) => {
    const current = Math.min(achievement.target, stats[achievement.stat]);
    return {
      ...achievement,
      current,
      unlocked: current >= achievement.target,
      progressPercent: achievement.target === 0 ? 100 : Math.round((current / achievement.target) * 100),
    };
  });
}
