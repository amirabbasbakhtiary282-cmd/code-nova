import { Badge } from "@/components/ui/badge";
import type { ContentStatus } from "@/server/repositories/types";

/** Publication state badge for lessons and exercises. Draft is never hidden silently. */
export function ContentStatusBadge({ status }: { status: ContentStatus }) {
  switch (status) {
    case "published":
      return <Badge variant="success">منتشر</Badge>;
    case "in_review":
      return <Badge variant="warning">در حال بازبینی</Badge>;
    case "approved":
      return <Badge variant="info">تأییدشده</Badge>;
    default:
      return <Badge variant="neutral">پیش‌نویس</Badge>;
  }
}

/** Persian label for a lifecycle status (list filters, descriptions). */
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "پیش‌نویس",
  in_review: "در حال بازبینی",
  approved: "تأییدشده",
  published: "منتشرشده",
};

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
