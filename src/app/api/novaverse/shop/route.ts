import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { equipItem, purchaseItem, setShareProfile } from "@/server/services/novaverse/shop";
import { boundedString, jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

const ACTIONS = new Set(["buy", "equip", "share"]);

/**
 * Cosmetic economy endpoints. Buying spends soft currency only, and equip/
 * share mutate the caller's own profile — no cross-user writes exist here.
 */
export const POST = novaverseRoute("shop", async ({ userId, body, seasonId }) => {
  const action = boundedString(body.action, 20);
  if (!action || !ACTIONS.has(action)) return jsonError(400, "invalid_action");
  const repos = getRepositories();

  if (action === "buy") {
    const itemKey = boundedString(body.itemKey, 80);
    if (!itemKey) return jsonError(400, "invalid_item");
    const result = await purchaseItem(repos, userId, itemKey, seasonId);
    if (!result.ok) {
      const status = result.reason === "unknown-item" ? 404 : result.reason === "insufficient" || result.reason === "not-purchasable" ? 409 : 409;
      return jsonError(status, result.reason);
    }
    return NextResponse.json({ ok: true, itemKey: result.item.key, coins: result.coins });
  }

  if (action === "equip") {
    if (body.itemKey !== null && typeof body.itemKey !== "string") return jsonError(400, "invalid_item");
    const itemKey = body.itemKey === null ? null : boundedString(body.itemKey, 80);
    if (body.itemKey !== null && !itemKey) return jsonError(400, "invalid_item");
    const result = await equipItem(repos, userId, itemKey, seasonId);
    if (!result.ok) return jsonError(result.reason === "unknown-item" ? 404 : 409, result.reason);
    return NextResponse.json({ ok: true, equipped: itemKey });
  }

  if (typeof body.enabled !== "boolean") return jsonError(400, "invalid_share");
  const result = await setShareProfile(repos, userId, body.enabled, seasonId);
  return NextResponse.json({ ok: true, shareProfile: result.shareProfile });
});
