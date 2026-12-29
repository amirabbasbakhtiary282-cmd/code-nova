// Quest service — builds the board from verified evidence and pays out claims.
//
// A claim is a two-step, idempotent write:
//   1. INSERT the claim row (unique per user+quest+period). `false` = already
//      claimed → the caller gets "already" and no XP is written.
//   2. Append the bonus to the XP ledger (also unique). A retried request can
//      therefore never pay twice, and a partially failed request heals itself
//      on the next attempt.
import { levelFromXp } from "@/features/gamification/level";
import { NOVAVERSE_TIMEZONE, REWARDS } from "@/features/novaverse/config";
import { dayPeriod, weekPeriod } from "@/features/novaverse/period";
import { resolveSeason } from "@/features/novaverse/catalog";
import { DAILY_QUEST_POOL, WEEKLY_QUEST_POOL, STORY_QUEST_CHAIN, buildQuestBoard, seasonQuestTemplates, type QuestActivity, type QuestBoard, type QuestView } from "@/features/novaverse/quests";
import { dailyChallengeFor } from "@/features/novaverse/bosses";
import { SKILLS, skillLevelFromXp } from "@/features/novaverse/skills";
import { awardBonus } from "./xp";
import type { AppRepositories } from "@/server/repositories";

const ALL_QUESTS = new Map(
  [
    ...DAILY_QUEST_POOL,
    ...WEEKLY_QUEST_POOL,
    ...STORY_QUEST_CHAIN,
    ...seasonQuestTemplates("s1", "html"),
  ].map((quest) => [quest.key, quest]),
);

export interface QuestLoadResult {
  board: QuestBoard;
  level: number;
  seasonId: string;
  seasonPeriodKey: string;
  dayKey: string;
  weekKey: string;
}

function toActivity(
  sources: Array<{ source: string; count: number; xp: number }>,
  skillLevels: Record<string, number>,
): QuestActivity {
  const bySource = new Map(sources.map((source) => [source.source, source]));
  return {
    lessons: bySource.get("lesson")?.count ?? 0,
    exercises: bySource.get("exercise")?.count ?? 0,
    quizzes: bySource.get("quiz")?.count ?? 0,
    bossSteps: bySource.get("boss_step")?.count ?? 0,
    duelWins: bySource.get("duel")?.count ?? 0,
    xp: sources.reduce((sum, source) => sum + source.xp, 0),
    skillLevels,
  };
}

export async function loadQuestBoard(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<QuestLoadResult> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const season = resolveSeason(now, tz);
  const day = dayPeriod(now, tz);
  const week = weekPeriod(now, tz);

  const profile = await repos.novaverse.ensureProfile(userId, season.id);
  const [daySources, weekSources, lifetimeSources, skillRows, claims] = await Promise.all([
    repos.novaverse.aggregateBySource(userId, day.start, day.end),
    repos.novaverse.aggregateBySource(userId, week.start, week.end),
    repos.novaverse.aggregateBySource(userId, new Date(0), null),
    repos.novaverse.listSkills(userId),
    repos.novaverse.listClaims(userId),
  ]);

  const skillLevels: Record<string, number> = {};
  const skillXpByKey = new Map(skillRows.map((row) => [row.skillKey, row.xp]));
  for (const skill of SKILLS) {
    skillLevels[skill.key] = skillLevelFromXp(skillXpByKey.get(skill.key) ?? 0);
  }

  const level = levelFromXp(profile.xpTotal);
  const board = buildQuestBoard({
    userId,
    now,
    day,
    week,
    season: { id: season.id, periodKey: season.periodKey, focusSkill: season.focusSkill },
    level,
    today: toActivity(daySources, skillLevels),
    thisWeek: toActivity(weekSources, skillLevels),
    lifetime: toActivity(lifetimeSources, skillLevels),
    claims: claims.map((claim) => ({ questKey: claim.questKey, periodKey: claim.periodKey })),
  });

  return {
    board,
    level,
    seasonId: season.id,
    seasonPeriodKey: season.periodKey,
    dayKey: day.key,
    weekKey: week.key,
  };
}

export type ClaimResult =
  | { ok: true; quest: QuestView; awardedXp: number; awardedCoins: number; level: number }
  | { ok: false; reason: "not_found" | "incomplete" | "already" | "locked" | "period_mismatch" };

/** Find a quest view anywhere on this player's board. */
function findQuest(result: QuestLoadResult, questKey: string): QuestView | null {
  const all = [...result.board.daily, ...result.board.weekly, ...result.board.story, ...result.board.season];
  return all.find((quest) => quest.key === questKey) ?? null;
}

export async function claimQuest(
  repos: AppRepositories,
  userId: number,
  questKey: string,
  options: { now?: Date; timeZone?: string } = {},
): Promise<ClaimResult> {
  if (typeof questKey !== "string" || questKey.length === 0 || questKey.length > 120) {
    return { ok: false, reason: "not_found" };
  }
  if (!ALL_QUESTS.has(questKey) && !questKey.startsWith("season-")) {
    return { ok: false, reason: "not_found" };
  }
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const loaded = await loadQuestBoard(repos, userId, { now, timeZone: tz });
  const quest = findQuest(loaded, questKey);
  if (!quest) return { ok: false, reason: "not_found" };
  if (quest.state === "locked") return { ok: false, reason: "locked" };
  if (quest.claimed) return { ok: false, reason: "already" };
  if (!quest.completed) return { ok: false, reason: "incomplete" };

  const claimed = await repos.novaverse.claimQuest(userId, {
    questKey: quest.key,
    periodKey: quest.periodKey,
    xp: quest.xp,
    coins: quest.coins,
  });
  if (!claimed) return { ok: false, reason: "already" };

  const award = await awardBonus(repos, userId, {
    source: "quest",
    sourceKey: `${quest.key}:${quest.periodKey}`,
    xp: quest.xp,
    coins: quest.coins,
    now,
    timeZone: tz,
  });

  const profile = await repos.novaverse.ensureProfile(userId, loaded.seasonId);
  return {
    ok: true,
    quest,
    awardedXp: award.awardedXp,
    awardedCoins: award.awardedCoins,
    level: levelFromXp(profile.xpTotal),
  };
}

export interface DailyChallengeState {
  dayKey: string;
  exerciseSlug: string | null;
  title: string;
  language: string;
  difficulty: "easy" | "challenge";
  completed: boolean;
  claimed: boolean;
  xp: number;
  coins: number;
  href: string;
}

export async function loadDailyChallenge(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<DailyChallengeState> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const day = dayPeriod(now, tz);
  const exercise = dailyChallengeFor(day.key);
  const [events, claims] = await Promise.all([
    repos.novaverse.listXpEvents(userId, day.start, day.end, 200),
    repos.novaverse.listClaims(userId),
  ]);
  const completed = exercise ? events.some((event) => event.source === "exercise" && event.sourceKey === exercise.slug) : false;
  return {
    dayKey: day.key,
    exerciseSlug: exercise?.slug ?? null,
    title: exercise?.title ?? "چالش امروز در حال آماده‌سازی است",
    language: exercise?.language ?? "html",
    difficulty: exercise?.difficulty ?? "easy",
    completed,
    claimed: claims.some((claim) => claim.questKey === "daily-challenge" && claim.periodKey === day.key),
    xp: REWARDS.dailyChallenge.xp,
    coins: REWARDS.dailyChallenge.coins,
    href: exercise ? `/lab?exercise=${encodeURIComponent(exercise.slug)}&novaverse=daily` : "/exercises",
  };
}

/**
 * Daily challenge bonus: only paid when TODAY's real exercise completion is in
 * the ledger. The exercise itself already paid normal XP elsewhere, so this is
 * a small bonus for showing up — never a repeatable farm (unique per day).
 */
export async function claimDailyChallenge(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<{ ok: true; awardedXp: number; awardedCoins: number } | { ok: false; reason: "incomplete" | "already" | "no_challenge" }> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const state = await loadDailyChallenge(repos, userId, { now, timeZone: tz });
  if (!state.exerciseSlug) return { ok: false, reason: "no_challenge" };
  if (!state.completed) return { ok: false, reason: "incomplete" };
  if (state.claimed) return { ok: false, reason: "already" };

  const claimed = await repos.novaverse.claimQuest(userId, {
    questKey: "daily-challenge",
    periodKey: state.dayKey,
    xp: state.xp,
    coins: state.coins,
  });
  if (!claimed) return { ok: false, reason: "already" };

  const award = await awardBonus(repos, userId, {
    source: "quest",
    sourceKey: `daily-challenge:${state.dayKey}`,
    xp: state.xp,
    coins: state.coins,
    now,
    timeZone: tz,
  });
  return { ok: true, awardedXp: award.awardedXp, awardedCoins: award.awardedCoins };
}
