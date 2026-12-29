// Quests — deterministic, server-evaluated objectives.
//
// A quest never tracks its own counters: progress is always derived from the
// XP ledger, which only contains server-verified activity. Claiming a quest
// writes an idempotent claim row and the bonus is awarded once per period.
// Daily quests rotate by (user, day) and weekly quests by (user, week), so the
// board never shows the same three tasks to everybody, and Nova AI can
// recommend the one that actually fits the learner's weak skill.
import { hashString, rotatePick, type Period } from "./period";

export type QuestKind = "daily" | "weekly" | "story" | "season";

/** Aggregated evidence a quest target can read. */
export interface QuestActivity {
  lessons: number;
  exercises: number;
  quizzes: number;
  bossSteps: number;
  duelWins: number;
  xp: number;
  skillLevels: Record<string, number>;
}

export const EMPTY_QUEST_ACTIVITY: QuestActivity = {
  lessons: 0,
  exercises: 0,
  quizzes: 0,
  bossSteps: 0,
  duelWins: 0,
  xp: 0,
  skillLevels: {},
};

export interface QuestTemplate {
  key: string;
  kind: QuestKind;
  title: string;
  description: string;
  metric: keyof Omit<QuestActivity, "skillLevels"> | `skill:${string}`;
  target: number;
  xp: number;
  coins: number;
  requiresLevel?: number;
  /** Sequential order for story quests (1-based). */
  storyIndex?: number;
  href: string;
  cta: string;
}

export const DAILY_QUEST_POOL: QuestTemplate[] = [
  {
    key: "daily-lesson",
    kind: "daily",
    title: "یک درس کامل کن",
    description: "یک درس از هر دوره‌ای را تا انتها بخوان و تکمیل کن.",
    metric: "lessons",
    target: 1,
    xp: 30,
    coins: 10,
    href: "/courses",
    cta: "رفتن به دوره‌ها",
  },
  {
    key: "daily-exercise",
    kind: "daily",
    title: "یک تمرین کد بزن",
    description: "در آزمایشگاه یک تمرین واقعی را با بررسی سرور پاس کن.",
    metric: "exercises",
    target: 1,
    xp: 30,
    coins: 10,
    href: "/exercises",
    cta: "دیدن تمرین‌ها",
  },
  {
    key: "daily-quiz",
    kind: "daily",
    title: "یک آزمون قبول شو",
    description: "آزمون پایان درس یا دوره را با موفقیت پشت سر بگذار.",
    metric: "quizzes",
    target: 1,
    xp: 35,
    coins: 12,
    href: "/courses",
    cta: "انتخاب آزمون",
  },
  {
    key: "daily-xp",
    kind: "daily",
    title: "امروز ۶۰ امتیاز جمع کن",
    description: "هر فعالیت آموزشی معتبر امتیاز می‌دهد؛ رسیدن به ۶۰ امتیاز یعنی امروز واقعاً یاد گرفتی.",
    metric: "xp",
    target: 60,
    xp: 25,
    coins: 8,
    href: "/novaverse",
    cta: "دیدن پیشرفت",
  },
  {
    key: "daily-boss-step",
    kind: "daily",
    title: "یک مرحله از باس را بزن",
    description: "یکی از مراحل نبرد باس را با ارزیابی واقعی سرور رد کن.",
    metric: "bossSteps",
    target: 1,
    xp: 40,
    coins: 14,
    href: "/novaverse/bosses",
    cta: "رفتن به باس‌ها",
  },
  {
    key: "daily-duel",
    kind: "daily",
    title: "یک دوئل را ببر",
    description: "چالش یک‌به‌یک با یک دوست؛ برنده امتیاز اضافه می‌گیرد.",
    metric: "duelWins",
    target: 1,
    xp: 35,
    coins: 15,
    href: "/novaverse/leagues",
    cta: "شروع دوئل",
  },
];

export const WEEKLY_QUEST_POOL: QuestTemplate[] = [
  {
    key: "weekly-five-lessons",
    kind: "weekly",
    title: "۵ درس در این هفته",
    description: "ریتم هفتگی‌ات را حفظ کن؛ ۵ درس واقعی در این هفته.",
    metric: "lessons",
    target: 5,
    xp: 90,
    coins: 30,
    href: "/courses",
    cta: "ادامه یادگیری",
  },
  {
    key: "weekly-three-exercises",
    kind: "weekly",
    title: "۳ تمرین در این هفته",
    description: "کد زدن یادگیری را تثبیت می‌کند؛ سه تمرین تأییدشده.",
    metric: "exercises",
    target: 3,
    xp: 90,
    coins: 30,
    href: "/exercises",
    cta: "انتخاب تمرین",
  },
  {
    key: "weekly-two-quizzes",
    kind: "weekly",
    title: "۲ آزمون در این هفته",
    description: "دو آزمون متفاوت را پاس کن تا فهمت سنجیده شود.",
    metric: "quizzes",
    target: 2,
    xp: 100,
    coins: 35,
    href: "/courses",
    cta: "آزمون‌ها",
  },
  {
    key: "weekly-xp",
    kind: "weekly",
    title: "۲۵۰ امتیاز در این هفته",
    description: "مجموع امتیاز هفته؛ نشانهٔ فعالیت پیوسته، نه یک تلاش شبانه.",
    metric: "xp",
    target: 250,
    xp: 80,
    coins: 30,
    href: "/novaverse",
    cta: "دیدن پیشرفت",
  },
  {
    key: "weekly-boss",
    kind: "weekly",
    title: "یک باس را شکست بده",
    description: "همهٔ مراحل یک نبرد باس را با ارزیابی واقعی کد/آزمون رد کن.",
    metric: "bossSteps",
    target: 3,
    xp: 120,
    coins: 45,
    href: "/novaverse/bosses",
    cta: "باس‌ها",
  },
];

export const STORY_QUEST_CHAIN: QuestTemplate[] = [
  {
    key: "story-first-steps",
    kind: "story",
    title: "اولین قدم‌های نووا",
    description: "اولین درس و اولین تمرینت را کامل کن؛ بلیت ورود به نوواورس.",
    metric: "lessons",
    target: 1,
    xp: 40,
    coins: 15,
    storyIndex: 1,
    href: "/courses",
    cta: "شروع",
  },
  {
    key: "story-code-trial",
    kind: "story",
    title: "آزمون کد",
    description: "پنج تمرین واقعی حل کن تا ثابت شود فقط تماشا نمی‌کنی.",
    metric: "exercises",
    target: 5,
    xp: 70,
    coins: 25,
    storyIndex: 2,
    href: "/exercises",
    cta: "تمرین‌ها",
  },
  {
    key: "story-knowledge-proof",
    kind: "story",
    title: "سند دانش",
    description: "سه آزمون متفاوت را پاس کن؛ حافظه با سنجش ساخته می‌شود.",
    metric: "quizzes",
    target: 3,
    xp: 80,
    coins: 30,
    storyIndex: 3,
    href: "/courses",
    cta: "آزمون‌ها",
  },
  {
    key: "story-first-boss",
    kind: "story",
    title: "نخستین شکست‌ناپذیر",
    description: "سه مرحلهٔ باس را رد کن و اولین جایزهٔ نبرد را بگیر.",
    metric: "bossSteps",
    target: 3,
    xp: 100,
    coins: 35,
    storyIndex: 4,
    href: "/novaverse/bosses",
    cta: "باس‌ها",
  },
  {
    key: "story-rival",
    kind: "story",
    title: "حریف من",
    description: "یک دوئل را ببر و رقابت سالم را تجربه کن.",
    metric: "duelWins",
    target: 1,
    xp: 90,
    coins: 35,
    storyIndex: 5,
    href: "/novaverse/leagues",
    cta: "دوئل",
  },
  {
    key: "story-season-hero",
    kind: "story",
    title: "قهرمان فصل",
    description: "۲۵۰ امتیاز در یک فصل جمع کن؛ مسیر استادی از همین‌جا شروع می‌شود.",
    metric: "xp",
    target: 250,
    xp: 150,
    coins: 60,
    storyIndex: 6,
    href: "/novaverse/seasons",
    cta: "فصل جاری",
  },
];

export function seasonQuestTemplates(seasonId: string, focusSkill: string): QuestTemplate[] {
  return [
    {
      key: `season-${seasonId}-xp`,
      kind: "season",
      title: "امتیاز فصل",
      description: "۱۵۰ امتیاز در همین فصل به‌دست بیاور.",
      metric: "xp",
      target: 150,
      xp: 80,
      coins: 30,
      href: "/novaverse/seasons",
      cta: "فصل جاری",
    },
    {
      key: `season-${seasonId}-lessons`,
      kind: "season",
      title: "درس‌های فصل",
      description: "چهار درس در این فصل کامل کن.",
      metric: "lessons",
      target: 4,
      xp: 80,
      coins: 30,
      href: "/courses",
      cta: "دوره‌ها",
    },
    {
      key: `season-${seasonId}-skill`,
      kind: "season",
      title: "مهارت کانونی فصل",
      description: "مهارت کانونی این فصل را به سطح ۲ برسان.",
      metric: `skill:${focusSkill}`,
      target: 2,
      xp: 90,
      coins: 35,
      href: "/novaverse/skills",
      cta: "درخت مهارت",
    },
  ];
}

function metricValue(activity: QuestActivity, metric: QuestTemplate["metric"]): number {
  if (metric.startsWith("skill:")) {
    return activity.skillLevels[metric.slice("skill:".length)] ?? 0;
  }
  const value = activity[metric as keyof Omit<QuestActivity, "skillLevels">];
  return typeof value === "number" ? value : 0;
}

export interface QuestView extends QuestTemplate {
  periodKey: string;
  progress: number;
  percent: number;
  completed: boolean;
  claimed: boolean;
  /** 'active' | 'locked' — story quests unlock one after another. */
  state: "active" | "locked";
}

export interface QuestBoardInput {
  userId: number;
  now: Date;
  day: Period;
  week: Period;
  season: { id: string; periodKey: string; focusSkill: string };
  level: number;
  today: QuestActivity;
  thisWeek: QuestActivity;
  lifetime: QuestActivity;
  claims: ReadonlyArray<{ questKey: string; periodKey: string }>;
  dailyCount?: number;
  weeklyCount?: number;
}

export interface QuestBoard {
  daily: QuestView[];
  weekly: QuestView[];
  story: QuestView[];
  season: QuestView[];
  completedCount: number;
  claimableCount: number;
}

function toView(
  template: QuestTemplate,
  activity: QuestActivity,
  periodKey: string,
  claimSet: Set<string>,
  state: "active" | "locked" = "active",
): QuestView {
  const raw = metricValue(activity, template.metric);
  const progress = Math.min(template.target, Math.max(0, raw));
  const completed = raw >= template.target;
  return {
    ...template,
    periodKey,
    progress,
    percent: template.target === 0 ? 100 : Math.round((progress / template.target) * 100),
    completed,
    claimed: claimSet.has(`${template.key}|${periodKey}`),
    state,
  };
}

/**
 * Build the whole board from stored evidence. Rotation is deterministic:
 * three dailies and three weeklies per user/period, story quests sequential,
 * season quests fixed for the season.
 */
export function buildQuestBoard(input: QuestBoardInput): QuestBoard {
  const dailyPick = rotatePick(DAILY_QUEST_POOL, `daily:${input.userId}:${input.day.key}`, input.dailyCount ?? 3);
  const weeklyPick = rotatePick(WEEKLY_QUEST_POOL, `weekly:${input.userId}:${input.week.key}`, input.weeklyCount ?? 3);

  const claimSet = new Set(input.claims.map((claim) => `${claim.questKey}|${claim.periodKey}`));

  const daily = dailyPick.map((template) => toView(template, input.today, input.day.key, claimSet));
  const weekly = weeklyPick.map((template) => toView(template, input.thisWeek, input.week.key, claimSet));

  // Story chain: only the next one or two steps are visible as active.
  const completedStory = new Set(
    input.claims.filter((claim) => claim.periodKey === "story").map((claim) => claim.questKey),
  );
  const firstOpen = STORY_QUEST_CHAIN.findIndex((template) => !completedStory.has(template.key));
  const story = STORY_QUEST_CHAIN.map((template, index) => {
    const active = firstOpen === -1 ? completedStory.has(template.key) : index <= firstOpen;
    return toView(template, input.lifetime, "story", claimSet, active ? "active" : "locked");
  }).filter((quest) => quest.state === "active" || quest.completed);

  const seasonTemplates = seasonQuestTemplates(input.season.id, input.season.focusSkill);
  const season = seasonTemplates.map((template) => toView(template, input.lifetime, input.season.periodKey, claimSet));

  const all = [...daily, ...weekly, ...story, ...season];
  return {
    daily,
    weekly,
    story,
    season,
    completedCount: all.filter((quest) => quest.completed).length,
    claimableCount: all.filter((quest) => quest.completed && !quest.claimed).length,
  };
}

/** Stable rotation seed used by Nova recommendations and tests. */
export function questRotationSeed(userId: number, periodKey: string): string {
  return `novaverse:${userId}:${periodKey}:${hashString(`${userId}|${periodKey}`)}`;
}
