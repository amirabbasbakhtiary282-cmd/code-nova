// Nova Insights — honest learning analytics.
//
// Every number here is derived from real inputs the caller supplies (progress
// snapshot, quiz attempts, learning days). There are NO synthetic scores and NO
// guessing: when data is insufficient the report says so instead of inventing a
// motivational percentage. Trend is computed from actual completion timestamps.

export interface InsightsInput {
  lessonsCompleted?: number;
  lessonsEnrolled?: number;
  lessonsAvailable?: number;
  coursesCompleted?: number;
  coursesEnrolled?: number;
  /** ISO date strings (any granularity) the learner studied on. */
  learningDays?: string[];
  /** ISO timestamps of lesson-completion events in the last N days. */
  completionTimestamps?: string[];
  passedQuizzes?: number;
  totalQuizzes?: number;
  /** Real weak/strong topic labels from quiz + progress analysis. */
  weakTopics?: string[];
  strongTopics?: string[];
  /** Per-topic graded-answer counts from real quiz attempts. */
  topicStats?: Array<{ topic: string; correct: number; wrong: number }>;
}

export interface TopicMastery {
  topic: string;
  attempts: number;
  correctRate: number;
  /** Transparent estimate in [0,100]: correctRate discounted by thin evidence. */
  mastery: number;
  evidence: "کم" | "متوسط" | "کافی";
}

/**
 * Mastery estimate with a published formula (no hidden model):
 *   mastery = round(100 × correctRate × (1 − exp(−attempts/4)))
 * The volume factor keeps a 1/1 topic from reading as "mastered": thin
 * evidence is discounted, which the UI copy states openly.
 */
export function estimateTopicMastery(stats: Array<{ topic: string; correct: number; wrong: number }> = []): TopicMastery[] {
  return stats
    .map((s) => {
      const attempts = Math.max(0, s.correct) + Math.max(0, s.wrong);
      if (attempts === 0) return null;
      const correctRate = Math.max(0, s.correct) / attempts;
      const volumeFactor = 1 - Math.exp(-attempts / 4);
      return {
        topic: s.topic,
        attempts,
        correctRate: Math.round(correctRate * 100) / 100,
        mastery: Math.round(100 * correctRate * volumeFactor),
        evidence: (attempts >= 8 ? "کافی" : attempts >= 3 ? "متوسط" : "کم") as TopicMastery["evidence"],
      };
    })
    .filter((m): m is TopicMastery => m !== null)
    .sort((a, b) => a.mastery - b.mastery || b.attempts - a.attempts);
}

export interface StreakResult {
  current: number;
  longest: number;
}

/** Compute current + longest streak from a set of study-day date strings. */
export function computeStreak(dayStrings: string[]): StreakResult {
  if (!dayStrings.length) return { current: 0, longest: 0 };
  const days = new Set(
    dayStrings
      .map((d) => {
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return null;
        return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      })
      .filter((d): d is string => d !== null),
  );
  const toKey = (dt: Date) => `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  let longest = 0;
  let run = 0;
  // Walk a window from the earliest to the latest day.
  const sorted = [...days].sort();
  let prev: string | null = null;
  for (const day of sorted) {
    if (prev && nextDay(prev) === day) run += 1;
    else run = 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  // Current streak: count back from today (or yesterday) while days exist.
  let current = 0;
  const cursor = new Date();
  // Allow the streak to be "alive" if the last study day is today or yesterday.
  if (!days.has(toKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days.has(toKey(cursor))) {
    current += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { current, longest };
}

function nextDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return toKeyLocal(dt);
}
function toKeyLocal(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export interface InsightsReport {
  hasEnoughData: boolean;
  completionPercent: number | null;
  currentStreak: number;
  longestStreak: number;
  quizzesPassed: number | null;
  recentCompletions: number;
  strongTopics: string[];
  weakTopics: string[];
  /** Weakest-first mastery estimates, only where graded evidence exists. */
  topicMastery: TopicMastery[];
  nextAction: string;
  warnings: string[];
}

export function analyzeProgress(input: InsightsInput = {}): InsightsReport {
  const warnings: string[] = [];
  const lessonsCompleted = input.lessonsCompleted ?? 0;
  const lessonsAvailable = input.lessonsAvailable ?? input.lessonsEnrolled ?? 0;
  const hasEnoughData = lessonsAvailable > 0 || (input.totalQuizzes ?? 0) > 0 || (input.learningDays?.length ?? 0) > 0;

  const completionPercent =
    lessonsAvailable > 0 ? Math.round((lessonsCompleted / lessonsAvailable) * 100) : null;
  if (completionPercent === null) warnings.push("دادهٔ کافی برای نرخ تکمیل وجود ندارد.");

  const streak = computeStreak(input.learningDays ?? []);
  const quizzesPassed =
    (input.totalQuizzes ?? 0) > 0
      ? Math.round(((input.passedQuizzes ?? 0) / (input.totalQuizzes ?? 0)) * 100)
      : null;
  if (quizzesPassed === null) warnings.push("هنوز آزمونی ثبت نشده است.");

  // Completion trend over last 14 days from real timestamps.
  const now = Date.now();
  const recentCompletions = (input.completionTimestamps ?? []).filter((t) => {
    const ts = new Date(t).getTime();
    return !Number.isNaN(ts) && now - ts <= 14 * 24 * 60 * 60 * 1000;
  }).length;

  let nextAction: string;
  if (completionPercent !== null && completionPercent < 30) {
    nextAction = "یک درس کوتاه از دورهٔ فعلی را تکمیل کن تا سرعت بگیری.";
  } else if ((input.weakTopics?.length ?? 0) > 0) {
    nextAction = `روی موضوعات ${input.weakTopics!.slice(0, 2).join(" و ")} تمرکز کن — بیشترین اشتباهات آنجا است.`;
  } else if (completionPercent === 100) {
    nextAction = "دوره را تکمیل کردی! یک پروژهٔ نهایی انتخاب کن.";
  } else {
    nextAction = "ادامهٔ مسیر یادگیری فعلی را ادامه بده.";
  }

  return {
    hasEnoughData,
    completionPercent,
    currentStreak: streak.current,
    longestStreak: streak.longest,
    quizzesPassed,
    recentCompletions,
    strongTopics: input.strongTopics ?? [],
    weakTopics: input.weakTopics ?? [],
    topicMastery: estimateTopicMastery(input.topicStats ?? []),
    nextAction,
    warnings,
  };
}

export function runInsightsEngine(_action: string, _message: string): { text: string; structured?: unknown } {
  // Insights are computed by the service from real data; this is a passthrough.
  return { text: "تحلیل آموزشی فقط از داده‌های واقعی پیشرفت محاسبه می‌شود." };
}
