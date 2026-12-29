import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { loadPlayerContext } from "@/server/services/novaverse/context";
import { isNovaVerseEnabled } from "@/features/novaverse/config";
import { getActiveAccount } from "@/server/authz/account";

export const dynamic = "force-dynamic";

/** Small, read-only summary used by the UI after mutations and by E2E tests. */
export async function GET() {
  if (!isNovaVerseEnabled()) return NextResponse.json({ ok: false, error: "novaverse_disabled" }, { status: 503 });
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (access.status === "disabled") return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });

  const context = await loadPlayerContext(getRepositories(), access.account.id, {
    skipAchievements: true,
  });
  return NextResponse.json({
    ok: true,
    userId: context.userId,
    level: context.level,
    xpTotal: context.xpTotal,
    coins: context.coins,
    season: context.season.id,
    weekXp: context.weekXp,
    todayXp: context.todayXp,
    league: { tier: context.league.tier.key, rank: context.league.selfRank, cohortSize: context.league.cohortSize },
    quests: {
      daily: context.dailyChallenge.dayKey,
      dailyChallengeCompleted: context.dailyChallenge.completed,
      dailyChallengeClaimed: context.dailyChallenge.claimed,
    },
    bossesDefeated: context.defeatedBosses.length,
    achievementsUnlocked: context.achievements.unlockedCount,
    equipped: { title: context.profile.equippedTitle, frame: context.profile.equippedFrame },
    shareProfile: context.profile.shareProfile,
  });
}
