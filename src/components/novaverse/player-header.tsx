// Player header — the NovaVerse identity card shared by every section.
// Server component: every number is computed server-side (ledger + profile).
import Link from "next/link";
import { Coins, Crown, Leaf, Sparkles, Trophy } from "lucide-react";
import { getShopItem } from "@/features/novaverse/catalog";
import { Progress } from "@/components/ui/progress";
import { XpBurst } from "./xp-burst";
import type { PlayerContext } from "@/server/services/novaverse/context";

export function PlayerHeader({
  context,
  displayName,
}: {
  context: PlayerContext;
  displayName: string;
}) {
  const title = context.profile.equippedTitle ? getShopItem(context.profile.equippedTitle) : null;
  const frame = context.profile.equippedFrame ? getShopItem(context.profile.equippedFrame) : null;
  const percentToNext = Math.round((context.xpIntoLevel / Math.max(1, context.xpIntoLevel + context.xpToNextLevel)) * 100);

  return (
    <section className="gradient-card mb-6 p-5 sm:p-6" aria-labelledby="nv-player-heading">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <span
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-[1.75rem] border border-primary/30 bg-primary/10 text-2xl ${frame?.style ?? ""}`}
            aria-hidden
          >
            🧑‍🚀
          </span>
          <div className="min-w-0">
            <p className="eyebrow mb-1">پروفایل بازیکن</p>
            <h1 id="nv-player-heading" className="page-title text-xl sm:text-2xl">
              {displayName}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-bold text-primary">
                <Sparkles className="h-3 w-3" aria-hidden /> سطح {context.level}
              </span>
              {title ? (
                <span className={`inline-flex items-center gap-1 rounded-full border border-border bg-surface-elevated px-2 py-0.5 font-semibold ${title.style}`}>
                  <Crown className="h-3 w-3" aria-hidden /> {title.title}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-elevated px-2 py-0.5 font-semibold text-warning">
                <Coins className="h-3 w-3" aria-hidden /> <span dir="ltr">{context.coins.toLocaleString("fa-IR")}</span> سکه
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-elevated px-2 py-0.5">
                <Leaf className="h-3 w-3" aria-hidden /> {context.season.title}
              </span>
              <XpBurst xp={context.syncedXp} />
            </div>
          </div>
        </div>

        <div className="min-w-56 flex-1 sm:max-w-sm">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>تا سطح {context.level + 1}</span>
            <span dir="ltr">
              {context.xpIntoLevel} / {context.xpIntoLevel + context.xpToNextLevel}
            </span>
          </div>
          <Progress value={percentToNext} label="پیشرفت تا سطح بعدی" />
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              امروز: <span dir="ltr">{context.todayXp}</span> از <span dir="ltr">{context.dailyCap}</span> XP
            </span>
            <Link href="/novaverse/profile" className="font-semibold text-primary hover:underline">
              پروفایل کامل ←
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "امتیاز کل", value: context.xpTotal, icon: Trophy, hint: "XP" },
          { label: "این هفته", value: context.weekXp, icon: Sparkles, hint: "XP" },
          { label: "این فصل", value: context.seasonXp, icon: Leaf, hint: "XP" },
          { label: "باس‌های شکست‌خورده", value: context.defeatedBosses.length, icon: Crown, hint: `از ${context.bosses.length}` },
        ].map((item) => (
          <div key={item.label} className="rounded-[1.35rem] border border-border bg-surface/60 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <item.icon className="h-3 w-3" aria-hidden /> {item.label}
            </p>
            <p className="mt-0.5 text-lg font-extrabold tabular-nums text-foreground">
              <span dir="ltr">{item.value.toLocaleString("fa-IR")}</span>{" "}
              <span className="text-[10px] font-normal text-muted-foreground">{item.hint}</span>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
