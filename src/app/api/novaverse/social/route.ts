import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import {
  blockUser,
  removeFriend,
  reportUser,
  respondToFriendRequest,
  sendFriendRequest,
  SocialError,
  unblockUser,
} from "@/server/services/novaverse/social";
import { boundedString, jsonError, novaverseRoute, positiveId } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["request", "respond", "remove", "block", "unblock", "report"]);

/**
 * Friend / block / report operations. Identity comes from the session; the
 * body only ever carries the *target* and the action, and every rule
 * (blocked pairs, friendship, self-targeting) is re-checked server-side.
 */
export const POST = novaverseRoute("social", async ({ userId, body }) => {
  const action = boundedString(body.action, 20);
  if (!action || !ACTIONS.has(action)) return jsonError(400, "invalid_action");
  const repos = getRepositories();

  try {
    switch (action) {
      case "request": {
        const identifier = boundedString(body.identifier, 190);
        if (!identifier) return jsonError(400, "invalid_identifier");
        const result = await sendFriendRequest(repos, userId, identifier);
        return NextResponse.json(result);
      }
      case "respond": {
        const requesterId = positiveId(body.requesterId);
        if (!requesterId || typeof body.accept !== "boolean") return jsonError(400, "invalid_request");
        await respondToFriendRequest(repos, userId, requesterId, body.accept);
        return NextResponse.json({ ok: true });
      }
      case "remove": {
        const friendId = positiveId(body.userId);
        if (!friendId) return jsonError(400, "invalid_user");
        await removeFriend(repos, userId, friendId);
        return NextResponse.json({ ok: true });
      }
      case "block": {
        const targetId = positiveId(body.userId);
        if (!targetId) return jsonError(400, "invalid_user");
        await blockUser(repos, userId, targetId);
        return NextResponse.json({ ok: true });
      }
      case "unblock": {
        const targetId = positiveId(body.userId);
        if (!targetId) return jsonError(400, "invalid_user");
        await unblockUser(repos, userId, targetId);
        return NextResponse.json({ ok: true });
      }
      case "report": {
        const targetId = positiveId(body.userId);
        const reason = boundedString(body.reason, 20);
        const details = typeof body.details === "string" ? body.details.slice(0, 1_000) : "";
        if (!targetId || !reason) return jsonError(400, "invalid_report");
        await reportUser(repos, userId, targetId, reason, details);
        return NextResponse.json({ ok: true });
      }
      default:
        return jsonError(400, "invalid_action");
    }
  } catch (error) {
    if (error instanceof SocialError) {
      const status = error.code === "not_found" ? 404 : error.code === "conflict" ? 409 : error.code === "blocked" || error.code === "self" ? 403 : 400;
      return jsonError(status, error.code, { message: error.message });
    }
    throw error;
  }
});
