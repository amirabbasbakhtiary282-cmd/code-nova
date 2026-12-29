import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { claimDailyChallenge } from "@/server/services/novaverse/quests";
import { jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

export const POST = novaverseRoute("questClaim", async ({ userId, now, timeZone }) => {
  const result = await claimDailyChallenge(getRepositories(), userId, { now, timeZone });
  if (!result.ok) {
    const status = result.reason === "already" ? 409 : 412;
    return jsonError(status, result.reason);
  }
  return NextResponse.json({ ok: true, awardedXp: result.awardedXp, awardedCoins: result.awardedCoins });
});
