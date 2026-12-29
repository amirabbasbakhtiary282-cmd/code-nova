// NovaVerse catalogue: achievements (unified with the existing badge rules),
// cosmetics shop, and season resolution.
//
// Important: the 18 existing achievements in
// src/features/gamification/achievements.ts are NOT redefined here. Their
// thresholds are imported and evaluated through the same `stat`/`target`
// fields the dashboard already uses, so "the badge you had" and "the badge
// NovaVerse tracks" can never disagree. NovaVerse only ADDS achievements for
// things that had no badge before (bosses, leagues, quests, duels, seasons).
import {
  ACHIEVEMENTS as BASE_ACHIEVEMENTS,
  type AchievementRarity,
  type ActivityStats,
} from "@/features/gamification/achievements";
import { SEASON_EPOCH, SEASON_LENGTH_WEEKS, SEASON_THEMES, type SeasonTheme } from "./config";
import { dayKey, dayRangeUtc, parseDayKey, weekKey, weeksBetween } from "./period";

export type AchievementCategory = "progress" | "skill" | "boss" | "social" | "league" | "season" | "quest";

export interface AchievementContext {
  activity: ActivityStats;
  xpTotal: number;
  level: number;
  bossesDefeated: number;
  bossSteps: number;
  questsClaimed: number;
  dailyQuestsClaimed: number;
  weeklyQuestsClaimed: number;
  duelWins: number;
  friends: number;
  squadMembers: number;
  seasonXp: number;
  /** Highest skill level reached across every branch. */
  topSkillLevel: number;
  skillsAtLevel2: number;
  league: { tier: string; rank: number } | null;
}

export interface AchievementDefinition {
  key: string;
  title: string;
  description: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  /** Secret achievements hide their title/description until unlocked. */
  hidden?: boolean;
  /** Cosmetic item granted together with the badge (optional). */
  rewardItemKey?: string;
  progress: (context: AchievementContext) => { current: number; target: number };
}

const baseAchievements: AchievementDefinition[] = BASE_ACHIEVEMENTS.map((definition) => ({
  key: definition.id,
  title: definition.title,
  description: definition.description,
  category: "progress",
  rarity: definition.rarity ?? "common",
  progress: (context) => ({
    current: Math.max(0, Number(context.activity[definition.stat] ?? 0)),
    target: definition.target,
  }),
}));

const leagueTierOrder = ["bronze", "silver", "gold", "platinum", "diamond"];

const novaverseAchievements: AchievementDefinition[] = [
  {
    key: "first-boss-step",
    title: "نخستین ضربه",
    description: "اولین مرحله از یک باس را با ارزیابی سرور رد کن",
    category: "boss",
    rarity: "common",
    progress: (context) => ({ current: context.bossSteps, target: 1 }),
  },
  {
    key: "first-boss",
    title: "باس‌کُش",
    description: "اولین باس را کامل شکست بده",
    category: "boss",
    rarity: "epic",
    rewardItemKey: "badge-boss-slayer",
    progress: (context) => ({ current: context.bossesDefeated, target: 1 }),
  },
  {
    key: "three-bosses",
    title: "شکارچی غول‌ها",
    description: "سه باس متفاوت را شکست بده",
    category: "boss",
    rarity: "legendary",
    rewardItemKey: "title-giant-hunter",
    progress: (context) => ({ current: context.bossesDefeated, target: 3 }),
  },
  {
    key: "all-bosses",
    title: "فاتح نوواورس",
    description: "هر شش باس را شکست بده",
    category: "boss",
    rarity: "legendary",
    rewardItemKey: "frame-conqueror",
    progress: (context) => ({ current: context.bossesDefeated, target: 6 }),
  },
  {
    key: "first-daily-quest",
    title: "برنامه‌ریز روزانه",
    description: "اولین مأموریت روزانه را کامل و دریافت کن",
    category: "quest",
    rarity: "common",
    progress: (context) => ({ current: context.dailyQuestsClaimed, target: 1 }),
  },
  {
    key: "ten-daily-quests",
    title: "ریتم‌ساز",
    description: "۱۰ مأموریت روزانه را دریافت کن",
    category: "quest",
    rarity: "rare",
    progress: (context) => ({ current: context.dailyQuestsClaimed, target: 10 }),
  },
  {
    key: "first-weekly-quest",
    title: "هفتهٔ پربار",
    description: "اولین مأموریت هفتگی را کامل کن",
    category: "quest",
    rarity: "rare",
    progress: (context) => ({ current: context.weeklyQuestsClaimed, target: 1 }),
  },
  {
    key: "story-complete",
    title: "قهرمان داستان",
    description: "تمام مأموریت‌های داستانی نووا را کامل کن",
    category: "quest",
    rarity: "legendary",
    rewardItemKey: "title-story-hero",
    progress: (context) => ({ current: context.questsClaimed, target: 6 }),
  },
  {
    key: "first-duel-win",
    title: "حریف‌شناس",
    description: "اولین دوئل را ببر",
    category: "social",
    rarity: "rare",
    progress: (context) => ({ current: context.duelWins, target: 1 }),
  },
  {
    key: "five-duel-wins",
    title: "بی‌رقیب",
    description: "پنج دوئل را ببر",
    category: "social",
    rarity: "epic",
    progress: (context) => ({ current: context.duelWins, target: 5 }),
  },
  {
    key: "first-friend",
    title: "همراه راه",
    description: "اولین دوستت را در نووا اضافه کن",
    category: "social",
    rarity: "common",
    progress: (context) => ({ current: context.friends, target: 1 }),
  },
  {
    key: "team-player",
    title: "بازیکن تیمی",
    description: "در یک گروه (Squad) عضو شو",
    category: "social",
    rarity: "rare",
    progress: (context) => ({ current: context.squadMembers, target: 1 }),
  },
  {
    key: "league-silver",
    title: "نقره‌ای شو",
    description: "به لیگ نقره‌ای برس",
    category: "league",
    rarity: "rare",
    progress: (context) => ({
      current: context.league ? leagueTierOrder.indexOf(context.league.tier) : 0,
      target: 1,
    }),
  },
  {
    key: "league-gold",
    title: "در مسیر طلا",
    description: "به لیگ طلایی برس",
    category: "league",
    rarity: "epic",
    progress: (context) => ({
      current: context.league ? leagueTierOrder.indexOf(context.league.tier) : 0,
      target: 2,
    }),
  },
  {
    key: "league-top-three",
    title: "سکوی هفته",
    description: "در جدول هفتگی لیگ در سه نفر اول باش",
    category: "league",
    rarity: "epic",
    progress: (context) => ({
      current: context.league && context.league.rank > 0 && context.league.rank <= 3 ? 1 : 0,
      target: 1,
    }),
  },
  {
    key: "season-participant",
    title: "شهروند فصل",
    description: "در یک فصل ۱۰۰ امتیاز جمع کن",
    category: "season",
    rarity: "rare",
    progress: (context) => ({ current: context.seasonXp, target: 100 }),
  },
  {
    key: "season-hero",
    title: "قهرمان فصل",
    description: "در یک فصل ۴۰۰ امتیاز جمع کن",
    category: "season",
    rarity: "epic",
    rewardItemKey: "frame-season-hero",
    progress: (context) => ({ current: context.seasonXp, target: 400 }),
  },
  {
    key: "skill-polymath",
    title: "چندمهارتی",
    description: "سه شاخهٔ مهارتی را به سطح ۲ برسان",
    category: "skill",
    rarity: "epic",
    progress: (context) => ({ current: context.skillsAtLevel2, target: 3 }),
  },
  {
    key: "skill-master",
    title: "استاد شاخه",
    description: "یک شاخهٔ مهارتی را به سطح ۵ برسان",
    category: "skill",
    rarity: "legendary",
    rewardItemKey: "title-skill-master",
    progress: (context) => ({ current: context.topSkillLevel, target: 5 }),
  },
  {
    key: "secret-night-owl",
    title: "جغد شب",
    description: "یک دستاورد مخفی؛ خودت کشفش کن.",
    category: "quest",
    rarity: "secret",
    hidden: true,
    progress: (context) => ({ current: context.xpTotal >= 600 ? 1 : 0, target: 1 }),
  },
  {
    key: "secret-collector",
    title: "کلکسیونر",
    description: "یک دستاورد مخفی؛ خودت کشفش کن.",
    category: "social",
    rarity: "secret",
    hidden: true,
    progress: (context) => ({ current: Math.min(1, context.friends >= 3 ? 1 : 0), target: 1 }),
  },
];

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [...baseAchievements, ...novaverseAchievements];

const ACHIEVEMENT_BY_KEY = new Map(ACHIEVEMENT_CATALOG.map((achievement) => [achievement.key, achievement]));

export function getAchievement(key: string): AchievementDefinition | null {
  return ACHIEVEMENT_BY_KEY.get(key) ?? null;
}

export interface AchievementView {
  key: string;
  title: string;
  description: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  hidden: boolean;
  unlocked: boolean;
  current: number;
  target: number;
  percent: number;
  rewardItemKey?: string;
}

/** Compose the catalogue with progress + stored unlocks (secret masking). */
export function evaluateCatalog(
  context: AchievementContext,
  unlockedKeys: readonly string[],
): AchievementView[] {
  const unlocked = new Set(unlockedKeys);
  return ACHIEVEMENT_CATALOG.map((achievement) => {
    const { current, target } = achievement.progress(context);
    const isUnlocked = unlocked.has(achievement.key);
    const clipCurrent = Math.min(current, target);
    const masked = Boolean(achievement.hidden) && !isUnlocked;
    return {
      key: achievement.key,
      title: masked ? "دستاورد مخفی" : achievement.title,
      description: masked ? "با ادامهٔ مسیر خودش باز می‌شود." : achievement.description,
      category: achievement.category,
      rarity: achievement.rarity,
      hidden: Boolean(achievement.hidden),
      unlocked: isUnlocked,
      current: masked ? 0 : clipCurrent,
      target: masked ? 1 : target,
      percent: isUnlocked ? 100 : masked ? 0 : target === 0 ? 100 : Math.round((clipCurrent / target) * 100),
      rewardItemKey: masked ? undefined : achievement.rewardItemKey,
    };
  });
}

/* --------------------------------- shop --------------------------------- */

export type CosmeticType = "title" | "frame" | "badge";

export interface ShopItem {
  key: string;
  title: string;
  description: string;
  type: CosmeticType;
  price: number;
  glyph: string;
  rarity: AchievementRarity;
  /** Rendered class tokens (purely visual). */
  style: string;
}

/**
 * Cosmetic-only shop. No item changes XP rates, quest targets, league rank or
 * content access — that is a hard rule of the economy (see docs/NOVAVERSE.md).
 */
export const SHOP_ITEMS: ShopItem[] = [
  { key: "title-explorer", title: "کاوشگر نووا", description: "عنوان پروفایل برای کسانی که دنیا را قدم می‌زنند.", type: "title", price: 80, glyph: "🧭", rarity: "common", style: "text-emerald-300" },
  { key: "title-bug-hunter", title: "شکارچی باگ", description: "عنوانی برای کسانی که خطاها را دوست دارند.", type: "title", price: 120, glyph: "🐞", rarity: "rare", style: "text-lime-300" },
  { key: "title-night-coder", title: "کدنویس شب", description: "برای جلسه‌های تمرین بعد از نیمه‌شب.", type: "title", price: 150, glyph: "🌙", rarity: "rare", style: "text-indigo-300" },
  { key: "title-refactorer", title: "بازآفرین", description: "کد بهتر، نه فقط کد بیشتر.", type: "title", price: 180, glyph: "♻️", rarity: "epic", style: "text-teal-300" },
  { key: "title-spark", title: "جرقه", description: "یادگاری فصل جرقه.", type: "title", price: 0, glyph: "✨", rarity: "rare", style: "text-yellow-300" },
  { key: "title-logic", title: "منطق‌گرا", description: "یادگاری فصل منطق.", type: "title", price: 0, glyph: "🧩", rarity: "rare", style: "text-violet-300" },
  { key: "title-algorithmist", title: "الگوریتم‌دان", description: "یادگاری فصل الگوریتم.", type: "title", price: 0, glyph: "🧠", rarity: "epic", style: "text-rose-300" },
  { key: "frame-aurora", title: "قاب شفق", description: "قاب پروفایل با گرادیان شفقی.", type: "frame", price: 0, glyph: "🌌", rarity: "epic", style: "ring-2 ring-fuchsia-400/60" },
  { key: "frame-datastream", title: "قاب جریان داده", description: "قاب پروفایل با الهام از داده.", type: "frame", price: 0, glyph: "📊", rarity: "rare", style: "ring-2 ring-sky-400/60" },
  { key: "frame-forest", title: "قاب جنگل", description: "جایزهٔ شکست جادوگر رنگ‌ها.", type: "frame", price: 0, glyph: "🍃", rarity: "rare", style: "ring-2 ring-emerald-400/60" },
  { key: "frame-peaks", title: "قاب قله", description: "جایزهٔ فرماندهٔ ترکیبی.", type: "frame", price: 0, glyph: "⛰️", rarity: "epic", style: "ring-2 ring-amber-400/60" },
  { key: "frame-ocean", title: "قاب اقیانوس", description: "جایزهٔ کراکن داده.", type: "frame", price: 0, glyph: "🌊", rarity: "epic", style: "ring-2 ring-cyan-400/60" },
  { key: "frame-season-hero", title: "قاب قهرمان فصل", description: "برای ۴۰۰ امتیاز در یک فصل.", type: "frame", price: 0, glyph: "🏆", rarity: "legendary", style: "ring-2 ring-amber-300/80" },
  { key: "frame-conqueror", title: "قاب فاتح", description: "برای شکست همهٔ باس‌ها.", type: "frame", price: 0, glyph: "👑", rarity: "legendary", style: "ring-2 ring-rose-300/80" },
  { key: "badge-html-gatekeeper", title: "نشان نگهبان HTML", description: "نشان شکست نگهبان دروازه.", type: "badge", price: 0, glyph: "🛡️", rarity: "common", style: "text-emerald-300" },
  { key: "badge-js-hydra", title: "نشان هیدرا", description: "نشان شکست هیدرای منطق.", type: "badge", price: 0, glyph: "🐉", rarity: "rare", style: "text-violet-300" },
  { key: "badge-boss-slayer", title: "نشان باس‌کُش", description: "برای اولین باس شکست‌خورده.", type: "badge", price: 0, glyph: "⚔️", rarity: "epic", style: "text-amber-300" },
  { key: "title-giant-hunter", title: "غول‌شکار", description: "برای سه باس شکست‌خورده.", type: "title", price: 0, glyph: "🏹", rarity: "legendary", style: "text-orange-300" },
  { key: "title-story-hero", title: "قهرمان داستان", description: "برای تکمیل زنجیرهٔ داستانی.", type: "title", price: 0, glyph: "📖", rarity: "legendary", style: "text-sky-300" },
  { key: "title-skill-master", title: "استاد شاخه", description: "برای رسیدن یک مهارت به سطح ۵.", type: "title", price: 0, glyph: "🎓", rarity: "legendary", style: "text-purple-300" },
  { key: "title-archon", title: "فرمانروا", description: "جایزهٔ فرمانروای الگوریتم.", type: "title", price: 0, glyph: "👾", rarity: "legendary", style: "text-rose-300" },
  { key: "frame-legend", title: "قاب افسانه", description: "گران‌ترین قاب فروشگاه؛ فقط تزئینی.", type: "frame", price: 600, glyph: "🌈", rarity: "legendary", style: "ring-2 ring-fuchsia-300/80" },
];

const SHOP_BY_KEY = new Map(SHOP_ITEMS.map((item) => [item.key, item]));

export function getShopItem(key: string): ShopItem | null {
  return SHOP_BY_KEY.get(key) ?? null;
}

/** Items that are earned (price 0) can never be purchased. */
export function isPurchasable(item: ShopItem): boolean {
  return item.price > 0;
}

/* -------------------------------- seasons ------------------------------- */

export interface SeasonInfo {
  /** Storage key: e.g. "s1". */
  id: string;
  /** Human readable: «فصل جرقه». */
  title: string;
  tagline: string;
  focusSkill: string;
  rewardItemKey: string;
  /** Monday start key of the season. */
  startKey: string;
  /** Monday start of the next season (exclusive end). */
  endKey: string;
  /** Period key used for season quests/claims. */
  periodKey: string;
  /** Exact UTC [start, end) instants of the season (for ledger queries). */
  startDate: Date;
  endDate: Date;
  totalWeeks: number;
}

const seasonTheme = (index: number): SeasonTheme => SEASON_THEMES[index % SEASON_THEMES.length];

/**
 * Resolve the active season from the calendar (8-week blocks anchored at
 * SEASON_EPOCH). Seasons are a presentation/reward layer only — they never
 * erase progress or XP when they end.
 */
export function resolveSeason(now: Date, timeZone: string): SeasonInfo {
  const currentWeek = weekKey(now, timeZone);
  const weeks = Math.max(0, weeksBetween(SEASON_EPOCH, currentWeek));
  const index = Math.floor(weeks / SEASON_LENGTH_WEEKS);
  const theme = seasonTheme(index);
  const startWeekOffset = index * SEASON_LENGTH_WEEKS;
  const epoch = parseDayKey(SEASON_EPOCH);
  const start = new Date(Date.UTC(epoch?.year ?? 2026, (epoch?.month ?? 1) - 1, (epoch?.day ?? 5) + startWeekOffset * 7));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + SEASON_LENGTH_WEEKS * 7));
  const toKey = (date: Date) =>
    `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  const id = `s${theme.id}`;
  return {
    id,
    title: `فصل ${theme.name.replace("فصل ", "")}`,
    tagline: theme.tagline,
    focusSkill: theme.focusSkill,
    rewardItemKey: theme.rewardItemKey,
    startKey: toKey(start),
    endKey: toKey(end),
    periodKey: `season:${id}`,
    startDate: dayRangeUtc(toKey(start), timeZone).start,
    endDate: dayRangeUtc(toKey(end), timeZone).start,
    totalWeeks: SEASON_LENGTH_WEEKS,
  };
}

/** Local calendar key for a season boundary (used in copy + tests). */
export function seasonBoundaryDay(season: SeasonInfo, now: Date, timeZone: string): string {
  return `${dayKey(now, timeZone)}|${season.startKey}`;
}
