// Cosmetic shop + inventory service.
//
// Economy rules (enforced here, not just in the copy):
//   • items are cosmetic only — title / frame / badge, nothing that changes
//     XP rates, access, quest targets or league rank;
//   • earned items (price 0) can never be bought, only unlocked by playing;
//   • prices are paid in soft currency that is only earned from real activity;
//   • no real money, no random boxes, no stake, no way to convert coins back.
import { SHOP_ITEMS, getShopItem, isPurchasable, type ShopItem } from "@/features/novaverse/catalog";
import type { AppRepositories, NovaVerseInventoryRecord } from "@/server/repositories";

export interface ShopItemView extends ShopItem {
  owned: boolean;
  equipped: boolean;
  affordable: boolean;
  purchasable: boolean;
}

export function buildShopView(
  coins: number,
  inventory: readonly NovaVerseInventoryRecord[],
  equipped: { title: string | null; frame: string | null },
): ShopItemView[] {
  const owned = new Set(inventory.map((item) => item.itemKey));
  return SHOP_ITEMS.map((item) => ({
    ...item,
    owned: owned.has(item.key),
    equipped: equipped.title === item.key || equipped.frame === item.key,
    affordable: coins >= item.price,
    purchasable: isPurchasable(item),
  }));
}

export type PurchaseResult =
  | { ok: true; item: ShopItem; coins: number }
  | { ok: false; reason: "unknown-item" | "not-purchasable" | "owned" | "insufficient" };

export async function purchaseItem(
  repos: AppRepositories,
  userId: number,
  itemKey: string,
  seasonId: string,
): Promise<PurchaseResult> {
  const item = getShopItem(itemKey);
  if (!item) return { ok: false, reason: "unknown-item" };
  if (!isPurchasable(item)) return { ok: false, reason: "not-purchasable" };
  const result = await repos.novaverse.purchaseItem(userId, item.key, item.price, "shop");
  if (result === "owned") return { ok: false, reason: "owned" };
  if (result === "insufficient") return { ok: false, reason: "insufficient" };
  const profile = await repos.novaverse.ensureProfile(userId, seasonId);
  return { ok: true, item, coins: profile.coins };
}

export type EquipResult =
  | { ok: true }
  | { ok: false; reason: "unknown-item" | "not-owned" | "not-equippable" };

/**
 * Equip a title or frame. Only owned, cosmetic items with a matching slot can
 * be equipped; passing `null` clears the slot.
 */
export async function equipItem(
  repos: AppRepositories,
  userId: number,
  itemKey: string | null,
  seasonId: string,
): Promise<EquipResult> {
  if (itemKey === null) {
    await repos.novaverse.updateProfileSettings(userId, { equippedTitle: null, equippedFrame: null });
    return { ok: true };
  }
  const item = getShopItem(itemKey);
  if (!item) return { ok: false, reason: "unknown-item" };
  if (item.type !== "title" && item.type !== "frame") return { ok: false, reason: "not-equippable" };
  const inventory = await repos.novaverse.listInventory(userId);
  if (!inventory.some((row) => row.itemKey === itemKey)) return { ok: false, reason: "not-owned" };
  await repos.novaverse.ensureProfile(userId, seasonId);
  await repos.novaverse.updateProfileSettings(
    userId,
    item.type === "title" ? { equippedTitle: itemKey } : { equippedFrame: itemKey },
  );
  return { ok: true };
}

/** Privacy toggle for competitive visibility (off by default). */
export async function setShareProfile(
  repos: AppRepositories,
  userId: number,
  share: boolean,
  seasonId: string,
): Promise<{ ok: true; shareProfile: boolean }> {
  await repos.novaverse.ensureProfile(userId, seasonId);
  const profile = await repos.novaverse.updateProfileSettings(userId, { shareProfile: share });
  return { ok: true, shareProfile: profile?.shareProfile ?? false };
}
