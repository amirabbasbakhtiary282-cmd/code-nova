import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { claimSquadQuest, createSquad, joinSquadByCode, leaveSquad, SocialError } from "@/server/services/novaverse/social";
import { boundedString, jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["create", "join", "leave", "claim"]);

export const POST = novaverseRoute("social", async ({ userId, body, now, timeZone }) => {
  const action = boundedString(body.action, 20);
  if (!action || !ACTIONS.has(action)) return jsonError(400, "invalid_action");
  const repos = getRepositories();
  try {
    switch (action) {
      case "create": {
        const name = boundedString(body.name, 40);
        if (!name) return jsonError(400, "invalid_name");
        const result = await createSquad(repos, userId, name);
        return NextResponse.json({ ok: true, squadId: result.squadId });
      }
      case "join": {
        const code = boundedString(body.code, 10);
        if (!code) return jsonError(400, "invalid_code");
        const result = await joinSquadByCode(repos, userId, code);
        return NextResponse.json({ ok: true, squadId: result.squadId });
      }
      case "leave":
        await leaveSquad(repos, userId);
        return NextResponse.json({ ok: true });
      case "claim": {
        const result = await claimSquadQuest(repos, userId, { now, timeZone });
        if (!result.ok) return jsonError(result.reason === "already" ? 409 : 412, result.reason);
        return NextResponse.json({ ok: true, awardedXp: result.awardedXp, awardedCoins: result.awardedCoins });
      }
      default:
        return jsonError(400, "invalid_action");
    }
  } catch (error) {
    if (error instanceof SocialError) {
      const status = error.code === "not_found" ? 404 : error.code === "full" || error.code === "conflict" ? 409 : 400;
      return jsonError(status, error.code, { message: error.message });
    }
    throw error;
  }
});
