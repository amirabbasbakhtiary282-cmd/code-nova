import { Badge } from "@/components/ui/badge";

const ROLE_LABELS: Record<string, string> = {
  learner: "زبان‌آموز",
  mentor: "مربی",
  admin: "مدیر",
  super_admin: "مدیر ارشد",
  content_manager: "مدیر محتوا",
  writer: "نویسنده",
  reviewer: "بازبین",
  instructor: "مدرس",
  moderator: "مدیر محتوای اجتماعی",
  analyst: "تحلیل‌گر",
};
const HIGHLIGHT = new Set(["admin", "super_admin"]);

/** Known roles get a Persian label; any other stored code is shown as-is, never hidden. */
export function RoleBadges({ roles }: { roles: string[] }) {
  if (roles.length === 0) return <span className="text-xs text-muted-foreground">بدون نقش</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {roles.map((role) => (
        <Badge key={role} variant={HIGHLIGHT.has(role) ? "primary" : role === "mentor" ? "info" : "neutral"}>
          {ROLE_LABELS[role] ?? <span dir="ltr">{role}</span>}
        </Badge>
      ))}
    </span>
  );
}

export function formatJoinDate(date: Date): string {
  return date.toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" });
}

/** Enabled/disabled account indicator. Disabled date, when set, is admin-facing only. */
export function StatusBadge({ disabledAt }: { disabledAt: Date | null }) {
  if (disabledAt) {
    return <Badge variant="warning">غیرفعال</Badge>;
  }
  return <Badge variant="success">فعال</Badge>;
}
