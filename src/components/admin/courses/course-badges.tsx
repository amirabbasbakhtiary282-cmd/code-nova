import { Badge } from "@/components/ui/badge";

/** Publication state badge. Draft (unpublished) is never labelled “حذف‌شده” or hidden silently. */
export function CourseStatusBadge({ published }: { published: boolean }) {
  return published ? <Badge variant="success">منتشر</Badge> : <Badge variant="warning">پیش‌نویس</Badge>;
}

const LANGUAGE_LABELS: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
  typescript: "TypeScript",
  react: "React",
  nextjs: "Next.js",
  git: "Git",
  nodejs: "Node.js",
  python: "Python",
  sql: "SQL",
  algorithms: "الگوریتم",
};

export function languageLabel(language: string): string {
  return LANGUAGE_LABELS[language] ?? language;
}

export const LEVEL_LABELS: Record<string, string> = {
  beginner: "مقدماتی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

export function levelLabel(level: string): string {
  return LEVEL_LABELS[level] ?? level;
}

export function formatCourseDate(date: Date): string {
  return date.toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" });
}
