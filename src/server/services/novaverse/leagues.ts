// Weekly leagues — fair cohorts, privacy-aware standings.
//
// Fairness model (all server-side, all explainable):
//   tier  = derived from the learner's level (bronze → diamond)
//   band  = derived from XP earned in the last 28 days (light / steady / active)
//   cohort = season + week + tier + band + room number (≤ 10 players)
//
// A brand-new learner therefore starts in bronze/light and can only meet
// other bronze/light players. Nobody is grouped by name, and no one can be
// pushed into a professional cohort by editing a request: tier/band/cohort are
// always recomputed here from stored activity.
import {
  LEAGUE_COHORT_SIZE,
  LEAGUE_TIERS,
  tierForLevel,
  type LeagueTier,
  type LeagueTierKey,
} from "@/features/novaverse/config";
import { weekPeriod } from "@/features/novaverse/period";
import type { AppRepositories, NovaVerseStandingRow } from "@/server/repositories";

export type ActivityBand = "light" | "steady" | "active";

export const ACTIVITY_BAND_LABELS: Record<ActivityBand, string> = {
  light: "سبک (کمتر از ۱۲۰ امتیاز در ۴ هفته)",
  steady: "پیوسته (۱۲۰ تا ۴۵۰ امتیاز در ۴ هفته)",
  active: "پرتلاش (بیش از ۴۵۰ امتیاز در ۴ هفته)",
};

export function activityBandFor(xp28: number): ActivityBand {
  if (xp28 < 120) return "light";
  if (xp28 < 450) return "steady";
  return "active";
}

export function cohortPrefix(seasonId: string, weekKeyValue: string, tier: LeagueTierKey, band: ActivityBand): string {
  return `${seasonId}:${weekKeyValue}:${tier}:${band}:`;
}

export interface LeagueEntryResult {
  cohortKey: string;
  tier: LeagueTier;
  band: ActivityBand;
  weekKey: string;
  joinedAt: Date;
  size: number;
}

/**
 * Join (or reuse) this week's cohort. Idempotent: a second visit reuses the
 * membership row created earlier, so the player's league never "reshuffles"
 * mid-week.
 */
export async function ensureLeagueEntry(
  repos: AppRepositories,
  userId: number,
  level: number,
  seasonId: string,
  now: Date,
  timeZone: string,
): Promise<LeagueEntryResult> {
  const week = weekPeriod(now, timeZone);
  const existing = await repos.novaverse.getLeagueEntry(userId, week.key);
  if (existing) {
    const tier = tierForLevel(level);
    return {
      cohortKey: existing.cohortKey,
      tier,
      band: bandFromCohortKey(existing.cohortKey) ?? "light",
      weekKey: week.key,
      joinedAt: existing.joinedAt,
      size: 0,
    };
  }

  const monthAgo = new Date(now.getTime() - 28 * 86_400_000);
  const recent = await repos.novaverse.sumXpInRange(userId, monthAgo, null);
  const band = activityBandFor(recent.xp);
  const tier = tierForLevel(level);
  const prefix = cohortPrefix(seasonId, week.key, tier.key, band);

  const rooms = await repos.novaverse.listLeagueCohorts(week.key, prefix);
  const openRoom = rooms.find((room) => room.size < LEAGUE_COHORT_SIZE);
  let size = 0;
  let cohortKey: string;
  if (openRoom) {
    cohortKey = openRoom.cohortKey;
    size = openRoom.size;
  } else {
    // Every room is full: open the next deterministically numbered room.
    const highest = rooms.reduce((max, room) => {
      const suffix = Number(room.cohortKey.slice(prefix.length));
      return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
    }, 0);
    cohortKey = `${prefix}${highest + 1}`;
  }

  const entry = await repos.novaverse.joinLeague({ userId, weekKey: week.key, cohortKey, tier: tier.key });
  return { cohortKey: entry.cohortKey, tier, band, weekKey: week.key, joinedAt: entry.joinedAt, size: size + 1 };
}

function bandFromCohortKey(cohortKey: string): ActivityBand | null {
  const parts = cohortKey.split(":");
  const candidate = parts[3];
  return candidate === "light" || candidate === "steady" || candidate === "active" ? candidate : null;
}

export interface LeagueStandingView {
  rank: number;
  /** Display name — anonymised unless the player opted in. */
  label: string;
  weeklyXp: number;
  level: number;
  isSelf: boolean;
  shareProfile: boolean;
}

export interface LeagueView {
  weekKey: string;
  weekStart: Date;
  weekEnd: Date;
  tier: LeagueTier;
  band: ActivityBand;
  cohortKey: string;
  standings: LeagueStandingView[];
  selfRank: number | null;
  selfWeeklyXp: number;
  cohortSize: number;
  /** Opt-in global table (only players who shared their profile). */
  publicTop: LeagueStandingView[];
  tiers: LeagueTier[];
}

export function anonymizedLabel(rank: number): string {
  return `یادگیرنده ناشناس #${rank}`;
}

function toView(row: NovaVerseStandingRow, rank: number, selfId: number, levelFromXp: (xp: number) => number): LeagueStandingView {
  const share = row.shareProfile || row.userId === selfId;
  return {
    rank,
    label: share ? row.name : anonymizedLabel(rank),
    weeklyXp: row.weeklyXp,
    level: levelFromXp(row.xpTotal),
    isSelf: row.userId === selfId,
    shareProfile: row.shareProfile,
  };
}

export async function loadLeagueView(
  repos: AppRepositories,
  userId: number,
  level: number,
  seasonId: string,
  now: Date,
  timeZone: string,
  levelFromXp: (xp: number) => number,
): Promise<LeagueView> {
  const entry = await ensureLeagueEntry(repos, userId, level, seasonId, now, timeZone);
  const week = weekPeriod(now, timeZone);
  const [rows, publicRows] = await Promise.all([
    repos.novaverse.listLeagueStandings(entry.cohortKey, week.start, week.end),
    repos.novaverse.listPublicLeaderboard(week.start, week.end, 10),
  ]);

  const standings: LeagueStandingView[] = rows.map((row, index) => toView(row, index + 1, userId, levelFromXp));
  const selfIndex = rows.findIndex((row) => row.userId === userId);
  const publicTop: LeagueStandingView[] = publicRows.map((row, index) => ({
    // Public table already filtered to opted-in players; never leak names from
    // the private league into this list.
    rank: index + 1,
    label: row.shareProfile ? row.name : anonymizedLabel(index + 1),
    weeklyXp: row.weeklyXp,
    level: levelFromXp(row.xpTotal),
    isSelf: row.userId === userId,
    shareProfile: row.shareProfile,
  }));

  return {
    weekKey: week.key,
    weekStart: week.start,
    weekEnd: week.end,
    tier: entry.tier,
    band: entry.band,
    cohortKey: entry.cohortKey,
    standings,
    selfRank: selfIndex >= 0 ? selfIndex + 1 : null,
    selfWeeklyXp: selfIndex >= 0 ? rows[selfIndex].weeklyXp : 0,
    cohortSize: rows.length,
    publicTop,
    tiers: LEAGUE_TIERS,
  };
}
