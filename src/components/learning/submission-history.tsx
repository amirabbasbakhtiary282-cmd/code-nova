"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { listMySubmissionHistory } from "@/features/personal/actions";
import type { SubmissionHistoryRecord } from "@/server/repositories/types";

const statusLabels: Record<string, { label: string; variant: "success" | "error" | "neutral" }> = {
  pass: { label: "قبول", variant: "success" },
  fail: { label: "رد", variant: "error" },
  saved: { label: "ذخیره‌شده", variant: "neutral" },
};

/**
 * Recent check results for the current exercise (logged-in users only).
 * Guests keep their attempts locally and this renders nothing.
 */
export function SubmissionHistory({ exerciseSlug }: { exerciseSlug: string }) {
  const [items, setItems] = useState<SubmissionHistoryRecord[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    listMySubmissionHistory(exerciseSlug, 5)
      .then((records) => {
        if (!cancelled) setItems(records);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [exerciseSlug]);

  if (items === null) {
    return (
      <p className="mt-4 rounded-lg border border-white/10 bg-surface/75 p-3 text-center text-xs text-muted-foreground">
        در حال بارگذاری تاریخچه ارسال‌ها…
      </p>
    );
  }

  if (items.length === 0) return null;

  return (
    <Card className="mt-4 border-white/10 bg-surface/75">
      <CardTitle className="flex items-center gap-2 text-sm">
        <History className="h-4 w-4 text-muted-foreground" aria-hidden />
        تاریخچه ارسال‌های این تمرین
      </CardTitle>
      <ul className="mt-3 space-y-1.5">
        {items.map((item) => {
          const status = statusLabels[item.status] ?? statusLabels.saved;
          return (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 px-3 py-2 text-xs text-muted-foreground">
              <span>{new Date(item.createdAt).toLocaleString("fa-IR")}</span>
              <Badge variant={status.variant}>{status.label}</Badge>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
