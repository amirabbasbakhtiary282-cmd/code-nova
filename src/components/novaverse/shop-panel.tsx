"use client";

import { useRouter } from "next/navigation";
import { Check, Coins, Eye, EyeOff, Loader2, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { postNovaVerse } from "./api";
import type { ShopItem } from "@/features/novaverse/catalog";

interface ShopState {
  coins: number;
  ownedKeys: string[];
  equippedTitle: string | null;
  equippedFrame: string | null;
}

/**
 * Cosmetic shop. Prices are shown from the catalogue, but the balance check and
 * the purchase itself are atomic on the server — the UI only ever reflects the
 * answer it receives.
 */
export function ShopPanel({
  items,
  initial,
  shareProfile,
}: {
  items: ShopItem[];
  initial: ShopState;
  shareProfile: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<ShopState>(initial);
  const [share, setShare] = useState(shareProfile);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const owned = new Set(state.ownedKeys);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-foreground">
          <ShoppingBag className="h-4 w-4 text-primary" aria-hidden /> فروشگاه ظاهر
        </p>
        <Badge variant="warning">
          <Coins className="h-3 w-3" aria-hidden /> موجودی: <span dir="ltr">{state.coins.toLocaleString("fa-IR")}</span>
        </Badge>
      </div>

      <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
        همهٔ آیتم‌ها ظاهری‌اند (عنوان، قاب، نشان). هیچ آیتمی امتیاز، رتبهٔ لیگ یا دسترسی به محتوا را تغییر نمی‌دهد؛
        سکه هم فقط از فعالیت بررسی‌شده به دست می‌آید.
      </p>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const isOwned = owned.has(item.key);
          const equipped = state.equippedTitle === item.key || state.equippedFrame === item.key;
          const busy = pendingKey === item.key;
          return (
            <li key={item.key} className={`surface-card nv-rarity-${item.rarity} flex flex-col p-4`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className={`text-xs font-extrabold ${item.style}`}>
                    <span aria-hidden>{item.glyph} </span>
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">{item.description}</p>
                </div>
                <Badge variant="neutral">{item.type}</Badge>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-warning">
                  <Coins className="h-3 w-3" aria-hidden /> <span dir="ltr">{item.price}</span>
                </span>
                {equipped ? (
                  <Button size="sm" variant="outline" onClick={async () => {
                    setPendingKey(item.key);
                    const result = await postNovaVerse("/api/novaverse/shop", { action: "equip", itemKey: null });
                    setPendingKey(null);
                    if (!result.ok) { setMessage({ tone: "error", text: result.message }); return; }
                    setState((current) => ({ ...current, equippedTitle: null, equippedFrame: null }));
                    setMessage({ tone: "ok", text: "برداشته شد." });
                    router.refresh();
                  }} disabled={busy}>
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                    برداشتن
                  </Button>
                ) : isOwned ? (
                  <Button size="sm" onClick={async () => {
                    setPendingKey(item.key);
                    const result = await postNovaVerse<{ equipped?: string }>("/api/novaverse/shop", { action: "equip", itemKey: item.key });
                    setPendingKey(null);
                    if (!result.ok) { setMessage({ tone: "error", text: result.message }); return; }
                    setState((current) => ({
                      ...current,
                      equippedTitle: item.type === "title" ? item.key : current.equippedTitle,
                      equippedFrame: item.type === "frame" ? item.key : current.equippedFrame,
                    }));
                    setMessage({ tone: "ok", text: `${item.title} تجهیز شد.` });
                    router.refresh();
                  }} disabled={busy}>
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                    تجهیز
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={async () => {
                    setPendingKey(item.key);
                    const result = await postNovaVerse<{ coins?: number }>("/api/novaverse/shop", { action: "buy", itemKey: item.key });
                    setPendingKey(null);
                    if (!result.ok) { setMessage({ tone: "error", text: result.message }); return; }
                    setState((current) => ({
                      ...current,
                      coins: Number(result.data.coins ?? current.coins),
                      ownedKeys: [...current.ownedKeys, item.key],
                    }));
                    setMessage({ tone: "ok", text: `${item.title} خریداری شد.` });
                    router.refresh();
                  }} disabled={busy || state.coins < item.price}>
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                    خرید
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/50 px-4 py-3">
        <div>
          <p className="text-xs font-bold text-foreground">نمایش نام در جدول عمومی</p>
          <p className="text-[10px] text-muted-foreground">پیش‌فرض خاموش است؛ در لیگ همیشه ناشناس می‌مانی تا خودت روشن کنی.</p>
        </div>
        <Button
          size="sm"
          variant={share ? "outline" : "secondary"}
          onClick={async () => {
            const next = !share;
            const result = await postNovaVerse<{ shareProfile?: boolean }>("/api/novaverse/shop", { action: "share", enabled: next });
            if (!result.ok) { setMessage({ tone: "error", text: result.message }); return; }
            setShare(Boolean(result.data.shareProfile));
            setMessage({ tone: "ok", text: next ? "نامت در جدول عمومی نمایش داده می‌شود." : "نامت پنهان شد." });
            router.refresh();
          }}
        >
          {share ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
          {share ? "روشن" : "خاموش"}
        </Button>
      </div>

      {message ? (
        <p role="status" className={`mt-3 text-[11px] font-semibold ${message.tone === "ok" ? "text-success" : "text-error"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
