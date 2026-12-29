import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { createDuel, SocialError } from "@/server/services/novaverse/social";
import { boundedString, jsonError, novaverseRoute, positiveId } from "@/server/services/novaverse/http";
import { isNovaVerseEnabled } from "@/features/novaverse/config";
import { getActiveAccount } from "@/server/authz/account";

export const dynamic = "force-dynamic";

export const POST = novaverseRoute("duelCreate", async ({ userId, body, now }) => {
  const opponentId = positiveId(body.opponentId);
  if (!opponentId) return jsonError(400, "invalid_opponent");
  const exerciseSlug = body.exerciseSlug === undefined ? undefined : boundedString(body.exerciseSlug, 190) ?? "";
  if (body.exerciseSlug !== undefined && !exerciseSlug) return jsonError(400, "invalid_exercise");
  try {
    const duel = await createDuel(getRepositories(), userId, { opponentId, exerciseSlug: exerciseSlug || undefined }, { now });
    return NextResponse.json({ ok: true, id: duel.id, exerciseSlug: duel.exerciseSlug, deadline: duel.deadline });
  } catch (error) {
    if (error instanceof SocialError) return jsonError(error.code === "not_friend" ? 403 : 400, error.code, { message: error.message });
    throw error;
  }
});

export async function GET() {
  if (!isNovaVerseEnabled()) return NextResponse.json({ ok: false, error: "novaverse_disabled" }, { status: 503 });
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (access.status === "disabled") return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  const { loadDuels } = await import("@/server/services/novaverse/social");
  const duels = await loadDuels(getRepositories(), access.account.id);
  return NextResponse.json({ ok: true, duels });
}
