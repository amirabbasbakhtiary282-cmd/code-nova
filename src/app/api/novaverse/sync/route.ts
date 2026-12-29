import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { loadPlayerContext } from "@/server/services/novaverse/context";
import { novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

/**
 * Idempotent projection of verified learning progress into the NovaVerse
 * ledger. Called after client-side completions and by the pages themselves —
 * calling it twice (or concurrently) cannot duplicate XP.
 */
export const POST = novaverseRoute("sync", async ({ userId }) => {
  const context = await loadPlayerContext(getRepositories(), userId);
  return NextResponse.json({
    ok: true,
    xpTotal: context.xpTotal,
    level: context.level,
    coins: context.coins,
    todayXp: context.todayXp,
    weekXp: context.weekXp,
    seasonXp: context.seasonXp,
    syncedXp: context.syncedXp,
    dailyCapRemaining: context.dailyCapRemaining,
    claimableQuests: context.dailyChallenge.claimed ? 0 : context.dailyChallenge.completed ? 1 : 0,
  });
});
