import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { claimQuest } from "@/server/services/novaverse/quests";
import { boundedString, jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

export const POST = novaverseRoute("questClaim", async ({ userId, body, now, timeZone }) => {
  const questKey = boundedString(body.questKey, 120);
  if (!questKey) return jsonError(400, "invalid_quest_key");
  const result = await claimQuest(getRepositories(), userId, questKey, { now, timeZone });
  if (!result.ok) {
    const status = result.reason === "not_found" ? 404 : result.reason === "locked" ? 403 : 409;
    return jsonError(status, result.reason);
  }
  return NextResponse.json({
    ok: true,
    questKey: result.quest.key,
    awardedXp: result.awardedXp,
    awardedCoins: result.awardedCoins,
    level: result.level,
  });
});
