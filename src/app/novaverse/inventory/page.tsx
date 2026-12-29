import Link from "next/link";
import { Backpack, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { ShopPanel } from "@/components/novaverse/shop-panel";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { SHOP_ITEMS, isPurchasable } from "@/features/novaverse/catalog";

export const dynamic = "force-dynamic";

export default async function NovaVerseInventoryPage() {
  const { context, displayName } = await loadPlayerPage();
  const ownedKeys = context.inventory.map((entry) => entry.itemKey);
  const shopItems = SHOP_ITEMS.filter(isPurchasable);

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="surface-card mb-5 p-5" aria-labelledby="nv-inventory-heading">
        <p className="eyebrow mb-1 flex items-center gap-1.5">
          <Backpack className="h-3.5 w-3.5" aria-hidden /> کوله‌پشتی
        </p>
        <h2 id="nv-inventory-heading" className="text-base font-extrabold text-foreground">
          {context.inventory.length} آیتم در کوله‌پشتی
        </h2>
        {context.inventory.length === 0 ? (
          <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
            هنوز آیتمی نداری. اولین باس یا دستاورد، یک نشان ظاهری به تو می‌دهد — فروشگاه هم با سکه‌هایت باز است.
          </p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {context.inventory.map((entry) => (
              <li key={entry.itemKey} className={`rounded-2xl border bg-surface/60 p-3 nv-rarity-${entry.item?.rarity ?? "common"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-xs font-extrabold ${entry.item?.style ?? "text-foreground"}`}>
                    <span aria-hidden>{entry.item?.glyph ?? "🎁"} </span>
                    {entry.item?.title ?? entry.itemKey}
                  </p>
                  {entry.equipped ? <Badge variant="success">تجهیزشده</Badge> : <Badge variant="neutral">{entry.item?.type ?? "آیتم"}</Badge>}
                </div>
                <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{entry.item?.description ?? ""}</p>
                <p className="mt-1 text-[9px] text-muted-foreground">منبع: {entry.source}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[10px] text-muted-foreground">
          <Sparkles className="mr-1 inline h-3 w-3" aria-hidden />
          آیتم‌های ویژهٔ باس و دستاورد قابل خرید نیستند؛ فقط با بازی به دست می‌آیند.
        </p>
      </section>

      <section className="surface-card p-5" aria-labelledby="nv-shop-heading">
        <h2 id="nv-shop-heading" className="sr-only">فروشگاه</h2>
        <ShopPanel
          items={shopItems}
          initial={{
            coins: context.coins,
            ownedKeys,
            equippedTitle: context.profile.equippedTitle,
            equippedFrame: context.profile.equippedFrame,
          }}
          shareProfile={context.profile.shareProfile}
        />
      </section>

      <p className="mt-4 text-center text-[10px] text-muted-foreground">
        سکه‌ها فقط از مسیر بررسی‌شده می‌آیند؛{" "}
        <Link href="/novaverse/quests" className="font-semibold text-primary hover:underline">مأموریت‌ها</Link> و{" "}
        <Link href="/novaverse/bosses" className="font-semibold text-primary hover:underline">باس‌ها</Link> بهترین منبع‌اند.
      </p>
    </div>
  );
}
