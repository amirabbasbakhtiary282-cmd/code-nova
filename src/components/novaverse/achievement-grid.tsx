"use client";

import { Lock, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import type { AchievementCategory, AchievementView } from "@/features/novaverse/catalog";

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  progress: "پیشرفت",
  skill: "مهارت",
  boss: "باس",
  social: "اجتماعی",
  league: "لیگ",
  season: "فصل",
  quest: "مأموریت",
};

const RARITY_LABELS: Record<AchievementView["rarity"], string> = {
  common: "معمولی",
  rare: "کمیاب",
  epic: "حماسی",
  legendary: "افسانه‌ای",
  secret: "پنهان",
};

export function AchievementGrid({ views }: { views: AchievementView[] }) {
  const [filter, setFilter] = useState<"all" | "unlocked" | "locked">("all");
  const [category, setCategory] = useState<AchievementCategory | "all">("all");

  const categories = useMemo(
    () => Array.from(new Set(views.map((view) => view.category))) as AchievementCategory[],
    [views],
  );

  const visible = views.filter((view) => {
    if (filter === "unlocked" && !view.unlocked) return false;
    if (filter === "locked" && view.unlocked) return false;
    if (category !== "all" && view.category !== category) return false;
    return true;
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border border-border bg-surface/60 p-1">
          {([
            ["all", "همه"],
            ["unlocked", "بازشده"],
            ["locked", "قفل"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`min-h-8 rounded-full px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filter === value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="nv-scroll-x flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCategory("all")}
            aria-pressed={category === "all"}
            className={`min-h-8 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold ${category === "all" ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface/60 text-muted-foreground hover:text-foreground"}`}
          >
            همهٔ دسته‌ها
          </button>
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={category === item}
              className={`min-h-8 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold ${category === item ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface/60 text-muted-foreground hover:text-foreground"}`}
            >
              {CATEGORY_LABELS[item]}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-[1.75rem] border border-dashed border-border bg-surface/40 p-6 text-center text-sm text-muted-foreground">
          با این فیلتر دستاوردی نیست.
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((view) => (
            <li key={view.key} className={`surface-card nv-rarity-${view.rarity} p-4 ${view.unlocked ? "" : "opacity-95"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-foreground">{view.hidden && !view.unlocked ? "دستاورد پنهان" : view.title}</p>
                  <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">
                    {view.hidden && !view.unlocked ? "با بازی باز می‌شود." : view.description}
                  </p>
                </div>
                <Badge variant={view.unlocked ? "success" : "neutral"}>
                  {view.unlocked ? <Sparkles className="h-3 w-3" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />}
                  {RARITY_LABELS[view.rarity]}
                </Badge>
              </div>
              {!view.hidden || view.unlocked ? (
                <div className="mt-3">
                  <Progress value={view.percent} label={`پیشرفت ${view.title}`} />
                  <p className="mt-1 text-[10px] text-muted-foreground" dir="ltr">
                    {Math.min(view.current, view.target)}/{view.target}
                  </p>
                </div>
              ) : null}
              {view.rewardItemKey && view.unlocked ? (
                <p className="mt-2 text-[10px] text-warning">پاداش ظاهری: {view.rewardItemKey}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
