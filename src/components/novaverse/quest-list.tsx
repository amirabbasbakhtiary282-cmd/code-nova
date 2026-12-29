"use client";

import Link from "next/link";
import { CheckCircle2, ChevronLeft, Coins, Sparkles, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ClaimButton } from "./claim-button";
import type { QuestView } from "@/features/novaverse/quests";

const PERIOD_LABEL: Record<string, string> = {
  day: "امروز",
  week: "این هفته",
};

export function QuestList({
  quests,
  emptyMessage,
  period,
}: {
  quests: QuestView[];
  emptyMessage: string;
  period?: string;
}) {
  if (quests.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-border bg-surface/40 p-6 text-center">
        <Target className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden />
        <p className="mt-2 text-sm text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {quests.map((quest) => (
        <li key={`${quest.key}|${quest.periodKey}`} className="rounded-[1.5rem] border border-border bg-surface/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-foreground">{quest.title}</p>
                {quest.completed ? (
                  <Badge variant="success"><CheckCircle2 className="h-3 w-3" aria-hidden /> کامل</Badge>
                ) : (
                  <Badge variant="neutral">{quest.kind === "daily" ? PERIOD_LABEL.day : quest.kind === "weekly" ? PERIOD_LABEL.week : quest.kind === "story" ? "داستانی" : "فصل"}</Badge>
                )}
                {quest.claimed ? <Badge variant="info">دریافت شد</Badge> : null}
                {period ? <span className="text-[10px] text-muted-foreground">{period}</span> : null}
              </div>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{quest.description}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-semibold text-primary">
                  <Sparkles className="h-3 w-3" aria-hidden /> <span dir="ltr">{quest.xp}</span> XP
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-warning">
                  <Coins className="h-3 w-3" aria-hidden /> <span dir="ltr">{quest.coins}</span>
                </span>
                <span dir="ltr" className="tabular-nums">
                  {quest.progress}/{quest.target}
                </span>
              </div>
              <div className="mt-2 max-w-md">
                <Progress value={quest.percent} label={`پیشرفت ${quest.title}`} />
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {quest.completed && !quest.claimed ? (
                <ClaimButton
                  endpoint="/api/novaverse/quests/claim"
                  payload={{ questKey: quest.key }}
                  label="دریافت پاداش"
                />
              ) : quest.claimed ? (
                <span className="text-[11px] font-semibold text-success">پاداش ثبت شد</span>
              ) : quest.state === "locked" ? (
                <ClaimButton endpoint="/api/novaverse/quests/claim" payload={{ questKey: quest.key }} label="قفل" locked />
              ) : (
                <Link href={quest.href} className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                  {quest.cta} <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                </Link>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
