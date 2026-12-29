// Player context — the single server-side aggregation used by every NovaVerse
// page and API. Nothing here trusts the client: level, XP, skills, world
// unlock state, league cohort and achievements are all derived from stored
// verified activity (see ./xp.ts).
import {
  DAILY_COIN_CAP,
  DAILY_XP_CAP,
  NOVAVERSE_TIMEZONE,
  REWARDS,
  SKILL_XP,
} from "@/features/novaverse/config";
import { levelFromXp, xpIntoLevel, xpToNextLevel } from "@/features/gamification/level";
import { dayPeriod, weekPeriod } from "@/features/novaverse/period";
import { resolveSeason, type SeasonInfo } from "@/features/novaverse/catalog";
import { buildSkillView, SKILLS, skillForCourse, type SkillProgressView } from "@/features/novaverse/skills";
import { buildWorldView, nextRegion, type RegionView } from "@/features/novaverse/worlds";
import { BOSSES, buildBossView, dailyChallengeFor, type BossView } from "@/features/novaverse/bosses";
import { getShopItem, type ShopItem } from "@/features/novaverse/catalog";
import { evaluateAchievements, type AchievementEvaluation } from "./achievements";
import { loadLeagueView, type LeagueView } from "./leagues";
import { syncVerifiedProgress } from "./xp";
import type { AchievementContext } from "@/features/novaverse/catalog";
import type { AppRepositories, NovaVerseProfileRecord, NovaVerseSourceCount } from "@/server/repositories";

export interface InventoryView {
  itemKey: string;
  item: ShopItem | null;
  source: string;
  acquiredAt: Date;
  equipped: boolean;
}

export interface DailyChallengeView {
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

export interface PlayerContext {
  userId: number;
  profile: NovaVerseProfileRecord;
  level: number;
  xpTotal: number;
  coins: number;
  xpIntoLevel: number;
  xpToNextLevel: number;
  todayXp: number;
  weekXp: number;
  seasonXp: number;
  dailyCap: number;
  dailyCapRemaining: number;
  dayKey: string;
  weekKey: string;
  season: SeasonInfo;
  skills: SkillProgressView[];
  world: RegionView[];
  focusRegion: RegionView | null;
  bosses: BossView[];
  defeatedBosses: string[];
  inventory: InventoryView[];
  achievements: AchievementEvaluation;
  league: LeagueView;
  dailyChallenge: DailyChallengeView;
  /** True when the projection added XP on this load (for the "+XP" burst). */
  syncedXp: number;
  /** Preserved streak badge from the dashboard (learning days, not XP). */
  createdAt: Date;
}

export interface LoadContextOptions {
  now?: Date;
  timeZone?: string;
  /** Skip the idempotent progress projection (e.g. read-only API reads). */
  skipSync?: boolean;
  skipAchievements?: boolean;
}

function toActivity(sources: NovaVerseSourceCount[], skills: Record<string, number>) {
  const bySource = new Map(sources.map((source) => [source.source, source]));
  return {
    lessons: bySource.get("lesson")?.count ?? 0,
    exercises: bySource.get("exercise")?.count ?? 0,
    quizzes: bySource.get("quiz")?.count ?? 0,
    bossSteps: bySource.get("boss_step")?.count ?? 0,
    duelWins: bySource.get("duel")?.count ?? 0,
    xp: sources.reduce((sum, source) => sum + source.xp, 0),
    skillLevels: skills,
  };
}

export async function loadPlayerContext(
  repos: AppRepositories,
  userId: number,
  options: LoadContextOptions = {},
): Promise<PlayerContext> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const season = resolveSeason(now, tz);
  const day = dayPeriod(now, tz);
  const week = weekPeriod(now, tz);

  let profile = await repos.novaverse.ensureProfile(userId, season.id);
  if (profile.seasonId !== season.id) {
    profile = (await repos.novaverse.updateProfileSettings(userId, { seasonId: season.id })) ?? profile;
  }

  const sync = options.skipSync
    ? { awardedXp: 0, awardedCoins: 0, newEvents: 0, clampedByCap: false }
    : await syncVerifiedProgress(repos, userId, now, tz);
  if (sync.newEvents > 0) {
    // Re-read the profile: the projection just moved the totals, and every
    // number below (level, XP bar, league tier, achievements) reads from it.
    profile = (await repos.novaverse.getProfile(userId)) ?? profile;
  }

  const [daySources, weekSources, seasonSources, lifetimeSources, skillRows, claims, bossStepRows, inventoryRows, todayEvents] =
    await Promise.all([
      repos.novaverse.aggregateBySource(userId, day.start, day.end),
      repos.novaverse.aggregateBySource(userId, week.start, week.end),
      repos.novaverse.aggregateBySource(userId, season.startDate, season.endDate),
      repos.novaverse.aggregateBySource(userId, new Date(0), null),
      repos.novaverse.listSkills(userId),
      repos.novaverse.listClaims(userId),
      repos.novaverse.listBossSteps(userId),
      repos.novaverse.listInventory(userId),
      repos.novaverse.listXpEvents(userId, day.start, day.end, 50),
    ]);

  const level = levelFromXp(profile.xpTotal);
  const skillXpByKey = new Map(skillRows.map((row) => [row.skillKey, row.xp]));
  const skills = SKILLS.map((skill) => buildSkillView(skill, skillXpByKey.get(skill.key) ?? 0));
  const skillLevels: Record<string, number> = {};
  for (const skill of skills) skillLevels[skill.key] = skill.level;

  const stepsByBoss = new Map<string, string[]>();
  for (const row of bossStepRows) {
    const list = stepsByBoss.get(row.bossKey) ?? [];
    list.push(row.stepKey);
    stepsByBoss.set(row.bossKey, list);
  }

  const bossViews = BOSSES.map((boss) =>
    buildBossView(boss, {
      completedSteps: stepsByBoss.get(boss.key) ?? [],
      defeated: BOSSES.find((item) => item.key === boss.key)?.steps.every((step) =>
        (stepsByBoss.get(boss.key) ?? []).includes(step.key),
      ) ?? false,
    }),
  );
  const defeatedBosses = bossViews.filter((boss) => boss.defeated).map((boss) => boss.key);
  const world = buildWorldView({ level, skills: skillLevels }, defeatedBosses);

  const league = await loadLeagueView(repos, userId, level, season.id, now, tz, levelFromXp);

  const todayXp = daySources.reduce((sum, source) => sum + source.xp, 0);
  const weekXp = weekSources.reduce((sum, source) => sum + source.xp, 0);
  const seasonXp = seasonSources.reduce((sum, source) => sum + source.xp, 0);

  const dailyExercise = dailyChallengeFor(day.key);
  const dailyDone = dailyExercise
    ? todayEvents.some((event) => event.source === "exercise" && event.sourceKey === dailyExercise.slug)
    : false;
  const dailyClaimed = claims.some(
    (claim) => claim.questKey === "daily-challenge" && claim.periodKey === day.key,
  );

  const inventory: InventoryView[] = inventoryRows.map((row) => ({
    itemKey: row.itemKey,
    item: getShopItem(row.itemKey),
    source: row.source,
    acquiredAt: row.acquiredAt,
    equipped: profile.equippedTitle === row.itemKey || profile.equippedFrame === row.itemKey,
  }));

  // Achievement evidence (same aggregates the quests/league used).
  const lifetimeActivity = toActivity(lifetimeSources, skillLevels);
  const dailyClaims = claims.filter((claim) => !claim.periodKey.startsWith("season:") && claim.periodKey.length === 10 && claim.questKey.startsWith("daily"));
  const weeklyClaims = claims.filter((claim) => claim.questKey.startsWith("weekly"));
  const achievementContext: AchievementContext = {
    // Badge thresholds reuse the dashboard's ActivityStats shape. The numeric
    // fields are filled from the ledger counts (server truth), while
    // totalLessons/completionPercent are informational for the UI.
    activity: {
      lessonsCompleted: lifetimeActivity.lessons,
      exercisesCompleted: lifetimeActivity.exercises,
      quizzesPassed: lifetimeActivity.quizzes,
      quizzesTaken: lifetimeActivity.quizzes,
      coursesCompleted: lifetimeSources.find((source) => source.source === "course")?.count ?? 0,
      currentStreak: 0,
      notesWritten: 0,
      bookmarksSaved: 0,
      xp: profile.xpTotal,
      level,
      xpIntoLevel: xpIntoLevel(profile.xpTotal),
      totalLessons: 0,
      completionPercent: 0,
    },
    xpTotal: profile.xpTotal,
    level,
    bossesDefeated: defeatedBosses.length,
    bossSteps: lifetimeActivity.bossSteps,
    questsClaimed: claims.length,
    dailyQuestsClaimed: dailyClaims.length,
    weeklyQuestsClaimed: weeklyClaims.length,
    duelWins: lifetimeActivity.duelWins,
    friends: await countFriends(repos, userId),
    squadMembers: (await repos.novaverse.getSquadForUser(userId)) ? 1 : 0,
    seasonXp,
    topSkillLevel: Math.max(0, ...skills.map((skill) => skill.level)),
    skillsAtLevel2: skills.filter((skill) => skill.level >= 2).length,
    league: league.selfRank ? { tier: league.tier.key, rank: league.selfRank } : null,
  };

  const achievements = options.skipAchievements
    ? { views: [], newlyUnlocked: [], grantedItems: [], total: 0, unlockedCount: 0 }
    : await evaluateAchievements(repos, userId, achievementContext);

  const inventoryWithAchievements =
    achievements.grantedItems.length > 0
      ? [
          ...inventory,
          ...achievements.grantedItems
            .filter((key) => !inventory.some((item) => item.itemKey === key))
            .map((key) => ({
              itemKey: key,
              item: getShopItem(key),
              source: "achievement",
              acquiredAt: now,
              equipped: false,
            })),
        ]
      : inventory;

  return {
    userId,
    profile,
    level,
    xpTotal: profile.xpTotal,
    coins: profile.coins,
    xpIntoLevel: xpIntoLevel(profile.xpTotal),
    xpToNextLevel: xpToNextLevel(profile.xpTotal),
    todayXp,
    weekXp,
    seasonXp,
    dailyCap: DAILY_XP_CAP,
    dailyCapRemaining: Math.max(0, DAILY_XP_CAP - todayXp),
    dayKey: day.key,
    weekKey: week.key,
    season,
    skills,
    world,
    focusRegion: nextRegion(world),
    bosses: bossViews,
    defeatedBosses,
    inventory: inventoryWithAchievements,
    achievements,
    league,
    dailyChallenge: {
      dayKey: day.key,
      exerciseSlug: dailyExercise?.slug ?? null,
      title: dailyExercise?.title ?? "چالش امروز در حال آماده‌سازی است",
      language: dailyExercise?.language ?? "html",
      difficulty: dailyExercise?.difficulty ?? "easy",
      completed: dailyDone,
      claimed: dailyClaimed,
      xp: REWARDS.dailyChallenge.xp,
      coins: REWARDS.dailyChallenge.coins,
      href: dailyExercise
        ? `/lab?exercise=${encodeURIComponent(dailyExercise.slug)}&novaverse=daily`
        : "/exercises",
    },
    syncedXp: sync.awardedXp,
    createdAt: profile.createdAt,
  };
}

async function countFriends(repos: AppRepositories, userId: number): Promise<number> {
  const friends = await repos.novaverse.listFriends(userId);
  return friends.length;
}

/** Skill XP constants re-exported for the coaching module and docs. */
export const SKILL_XP_TABLE = SKILL_XP;
export const DAILY_LIMITS = { xp: DAILY_XP_CAP, coins: DAILY_COIN_CAP } as const;
export { skillForCourse };
