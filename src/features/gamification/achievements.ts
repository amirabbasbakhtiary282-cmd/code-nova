// Achievement (badge) catalog — real thresholds computed from stored activity.
// Deliberately count-based and verifiable: no XP for trivial actions like
// opening a page. Shared by the dashboard (display) and stats-service (compute).
export type AchievementRarity = "common" | "rare" | "epic" | "legendary" | "secret";

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  /**
   * Visual rarity tier. It never changes a reward or unlocks anything by
   * itself — the threshold below is the only rule, so the badge stays honest.
   */
  rarity?: AchievementRarity;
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
  { id: "first-lesson", rarity: "common", title: "آغازگر", description: "اولین درس را کامل کن", target: 1, stat: "lessonsCompleted" },
  { id: "ten-lessons", rarity: "common", title: "پیشگام", description: "۱۰ درس کامل کن", target: 10, stat: "lessonsCompleted" },
  { id: "thirty-lessons", rarity: "rare", title: "سخت‌کوش", description: "۳۰ درس کامل کن", target: 30, stat: "lessonsCompleted" },
  { id: "sixty-lessons", rarity: "epic", title: "استاد درس‌ها", description: "۶۰ درس کامل کن", target: 60, stat: "lessonsCompleted" },
  { id: "first-exercise", rarity: "common", title: "کدنویس تازه‌کار", description: "اولین تمرین را حل کن", target: 1, stat: "exercisesCompleted" },
  { id: "ten-exercises", rarity: "rare", title: "حل‌کننده", description: "۱۰ تمرین حل کن", target: 10, stat: "exercisesCompleted" },
  { id: "thirty-exercises", rarity: "epic", title: "استاد تمرین", description: "۳۰ تمرین حل کن", target: 30, stat: "exercisesCompleted" },
  { id: "first-quiz-pass", rarity: "common", title: "قبولی", description: "در اولین آزمون پذیرفته شو", target: 1, stat: "quizzesPassed" },
  { id: "ten-quiz-passes", rarity: "rare", title: "تیزذهن", description: "۱۰ آزمون متفاوت را با موفقیت پشت سر بگذار", target: 10, stat: "quizzesPassed" },
  { id: "thirty-quiz-passes", rarity: "epic", title: "دایرةالمعارف", description: "۳۰ آزمون متفاوت را بگذران", target: 30, stat: "quizzesPassed" },
  { id: "first-course", rarity: "rare", title: "فاتح دوره", description: "اولین دوره را ۱۰۰٪ کامل کن", target: 1, stat: "coursesCompleted" },
  { id: "three-courses", rarity: "epic", title: "کاوشگر", description: "۳ دوره را کامل کن", target: 3, stat: "coursesCompleted" },
  { id: "all-courses", rarity: "legendary", title: "استاد کدنوا", description: "همه ۱۰ دوره را کامل کن", target: 10, stat: "coursesCompleted" },
  { id: "streak-3", rarity: "common", title: "استمرار ۳ روزه", description: "۳ روز پیاپی مطالعه کن", target: 3, stat: "currentStreak" },
  { id: "streak-7", rarity: "rare", title: "هفته طلایی", description: "۷ روز پیاپی مطالعه کن", target: 7, stat: "currentStreak" },
  { id: "streak-30", rarity: "legendary", title: "انضباط آهنین", description: "۳۰ روز پیاپی مطالعه کن", target: 30, stat: "currentStreak" },
  { id: "first-note", rarity: "common", title: "یادداشت‌بردار", description: "اولین یادداشت شخصی را ذخیره کن", target: 1, stat: "notesWritten" },
  { id: "ten-notes", rarity: "rare", title: "معماری دانش", description: "۱۰ یادداشت شخصی ذخیره کن", target: 10, stat: "notesWritten" },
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
