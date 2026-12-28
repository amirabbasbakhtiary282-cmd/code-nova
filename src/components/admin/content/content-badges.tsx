import { Badge } from "@/components/ui/badge";
import type { ContentStatus } from "@/server/repositories/types";

/** Publication state badge for lessons and exercises. Draft is never hidden silently. */
export function ContentStatusBadge({ status }: { status: ContentStatus }) {
  return status === "published" ? (
    <Badge variant="success">منتشر</Badge>
  ) : (
    <Badge variant="warning">پیش‌نویس</Badge>
  );
}

export function formatContentDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" });
}

export function formatContentDateTime(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("fa-IR", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "آسان",
  challenge: "چالش",
};
