// NovaVerse — shared configuration and safety limits.
//
// Everything in this file is deterministic and side-effect free: it is used
// by the server (awarding, leagues, quests), by tests, and by the UI copy.
// No XP value here is trusted from a client — the server always recomputes
// the reward from verified activity and writes it through the ledger.

/**
 * Roll-out switch. NovaVerse is enabled by default because the implementation
 * ships complete, but an operator can disable the whole surface instantly
 * (kill switch) without a deploy: set NOVAVERSE_ENABLED=false.
 * Disabled = routes 404, nav link hidden, APIs answer 503.
 */
export function isNovaVerseEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NOVAVERSE_ENABLED ?? "").trim().toLowerCase();
  if (!raw) return true;
  return !["0", "false", "off", "no", "disabled"].includes(raw);
}

/** Timezone used for day/week boundaries (Iran has no DST since 2022). */
export const NOVAVERSE_TIMEZONE = process.env.NOVAVERSE_TIMEZONE?.trim() || "Asia/Tehran";

/** Hard ceiling on XP a learner can earn per local day — anti-farming guard. */
export const DAILY_XP_CAP = 700;
/** Same idea for soft currency; coins are cosmetic-only. */
export const DAILY_COIN_CAP = 260;

/** Server-verified reward table (XP, coins). */
export const REWARDS = {
  lesson: { xp: 20, coins: 6 },
  exercise: { xp: 25, coins: 8 },
  quiz: { xp: 30, coins: 10 },
  course: { xp: 100, coins: 35 },
  bossStep: { xp: 40, coins: 12 },
  bossComplete: { xp: 120, coins: 45 },
  duelWin: { xp: 60, coins: 25 },
  dailyChallenge: { xp: 45, coins: 15 },
  seasonMilestone: { xp: 80, coins: 30 },
} as const;

/** Skill XP is a separate track from general XP (never interchangeable). */
export const SKILL_XP = {
  lesson: 8,
  exercise: 14,
  quiz: 6,
  bossStep: 22,
  bossComplete: 40,
} as const;

export type LeagueTierKey = "bronze" | "silver" | "gold" | "platinum" | "diamond";

export interface LeagueTier {
  key: LeagueTierKey;
  title: string;
  /** Minimum level for the tier. */
  minLevel: number;
  medal: string;
  accent: string;
}

/**
 * Tiers are earned through learning volume, never bought. A newcomer starts in
 * bronze and can only meet players of a similar level AND similar recent
 * activity, which is why cohort keys include an activity band as well.
 */
export const LEAGUE_TIERS: LeagueTier[] = [
  { key: "bronze", title: "لیگ برنزی", minLevel: 1, medal: "🥉", accent: "text-amber-500" },
  { key: "silver", title: "لیگ نقره‌ای", minLevel: 4, medal: "🥈", accent: "text-slate-300" },
  { key: "gold", title: "لیگ طلایی", minLevel: 7, medal: "🥇", accent: "text-yellow-400" },
  { key: "platinum", title: "لیگ پلاتینی", minLevel: 11, medal: "💠", accent: "text-cyan-300" },
  { key: "diamond", title: "لیگ الماسی", minLevel: 16, medal: "💎", accent: "text-sky-300" },
];

export function tierForLevel(level: number): LeagueTier {
  let found = LEAGUE_TIERS[0];
  for (const tier of LEAGUE_TIERS) {
    if (level >= tier.minLevel) found = tier;
  }
  return found;
}

/** Max members in one league cohort — small enough for a real race. */
export const LEAGUE_COHORT_SIZE = 10;
/** Max members in a squad (team competition). */
export const SQUAD_MAX_MEMBERS = 5;
/** Max open duels a player can have at once (abuse/noise guard). */
export const DUEL_MAX_OPEN = 5;
/** Duel deadline window, in hours. */
export const DUEL_DEADLINE_HOURS = 48;

export const SEASON_LENGTH_WEEKS = 8;
/**
 * Display goal for the season progress bar. It is not a cap and never gates
 * anything — XP keeps accumulating past it; the bar just needs an honest
 * denominator that does not depend on how far into the season we are.
 */
export const SEASON_XP_GOAL = 600;
/** Monday that anchors season 1 (used to derive the season from the date). */
export const SEASON_EPOCH = "2026-01-05";

export interface SeasonTheme {
  id: number;
  name: string;
  tagline: string;
  focusSkill: string;
  rewardItemKey: string;
}

export const SEASON_THEMES: SeasonTheme[] = [
  { id: 1, name: "فصل جرقه", tagline: "اولین خط کد، اولین پیروزی", focusSkill: "html", rewardItemKey: "title-spark" },
  { id: 2, name: "فصل رنگ", tagline: "دنیا را با CSS شکل بده", focusSkill: "css", rewardItemKey: "frame-aurora" },
  { id: 3, name: "فصل منطق", tagline: "JavaScript؛ زبان تعامل", focusSkill: "javascript", rewardItemKey: "title-logic" },
  { id: 4, name: "فصل داده", tagline: "از کوئری تا بینش", focusSkill: "sql", rewardItemKey: "frame-datastream" },
  { id: 5, name: "فصل الگوریتم", tagline: "سریع‌تر، هوشمندانه‌تر", focusSkill: "algorithms", rewardItemKey: "title-algorithmist" },
];

/** Rate limits for NovaVerse mutation endpoints (per user, fixed window). */
export const NOVAVERSE_RATE_LIMITS = {
  sync: { limit: 12, windowMs: 60_000 },
  questClaim: { limit: 20, windowMs: 60_000 },
  bossStep: { limit: 30, windowMs: 60_000 },
  duelCreate: { limit: 6, windowMs: 60_000 },
  duelSubmit: { limit: 20, windowMs: 60_000 },
  social: { limit: 30, windowMs: 60_000 },
  shop: { limit: 20, windowMs: 60_000 },
} as const;
