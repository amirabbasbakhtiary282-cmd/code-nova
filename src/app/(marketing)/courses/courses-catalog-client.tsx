"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PageIntro } from "@/components/layout/page-intro";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import type { Course } from "@/types";

const levelLabels: Record<"beginner" | "intermediate" | "advanced", string> = {
  beginner: "مقدماتی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

const languageLabels: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
  react: "React",
  git: "Git",
  typescript: "TypeScript",
  nodejs: "Node.js",
  python: "Python",
  sql: "SQL",
  algorithms: "الگوریتم",
};

type LevelFilter = "all" | "beginner" | "intermediate" | "advanced";

export function CoursesCatalogClient({ courses }: { courses: Course[] }) {
  const [query, setQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all");
  const levels = useMemo(() => Array.from(new Set(courses.map((course) => course.level))), [courses]);

  const filtered = useMemo(() => {
    const q = query.trim();
    return courses.filter((course) => {
      if (levelFilter !== "all" && course.level !== levelFilter) return false;
      if (!q) return true;
      return (
        course.title.includes(q) ||
        course.description.includes(q) ||
        (languageLabels[course.language] ?? course.language).toLowerCase().includes(q.toLowerCase())
      );
    });
  }, [query, levelFilter, courses]);

  const hasFilters = query.length > 0 || levelFilter !== "all";

  return (
    <main className="page-container">
      <PageIntro
        eyebrow="کاتالوگ یادگیری"
        title="دوره‌ها"
        description="مسیرهای فارسی و مرحله‌ای برای ساخت مهارت، از پایه‌های وب تا الگوریتم و پایگاه داده."
        actions={<Badge variant="primary">{courses.length} دوره · {filtered.length} نتیجه</Badge>}
      />

      <section aria-label="جست‌وجو و فیلتر دوره‌ها" className="surface-card mb-6 p-4 sm:p-5">
        <label htmlFor="course-search" className="mb-2 block text-sm font-semibold text-foreground">جست‌وجو در دوره‌ها</label>
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            id="course-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="مثلاً: پایتون، ری‌اکت، الگوریتم…"
            aria-label="جستجو در دوره‌ها"
            className="field pr-10"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="فیلتر سطح دوره">
          <button type="button" aria-pressed={levelFilter === "all"} onClick={() => setLevelFilter("all")} className="chip">همه سطوح</button>
          {levels.map((level) => (
            <button key={level} type="button" aria-pressed={levelFilter === level} onClick={() => setLevelFilter(level)} className="chip">
              {levelLabels[level] ?? level}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="surface-card p-8 text-center sm:p-12">
          <h2 className="text-lg font-bold text-foreground">دوره‌ای با این مشخصات پیدا نشد</h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">عبارت دیگری را امتحان کن یا فیلترها را پاک کن.</p>
          {hasFilters ? <Button variant="outline" className="mt-5" onClick={() => { setQuery(""); setLevelFilter("all"); }}>پاک کردن فیلترها</Button> : null}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => (
            <Link key={course.id} href={`/courses/${course.slug}`} className="group block h-full">
              <Card className="flex h-full flex-col transition-colors group-hover:border-primary/40 group-hover:shadow-[var(--shadow-depth)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-primary">{languageLabels[course.language] ?? course.language}</p>
                    <CardTitle className="text-xl">{course.title}</CardTitle>
                  </div>
                  <Badge variant={course.level === "beginner" ? "success" : "info"}>{levelLabels[course.level] ?? course.level}</Badge>
                </div>
                <CardBody className="mt-3 line-clamp-4 flex-1">{course.description}</CardBody>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>{course.lessonCount} درس · {course.durationMinutes} دقیقه</span>
                  <span className="font-semibold text-primary">مشاهده دوره ←</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
