"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { PageEnter } from "@/components/ui/page-enter";
import { Reveal } from "@/components/ui/reveal";
import { courses } from "@/content/courses/courses";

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

const chip = (active: boolean) =>
  `inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 transition-colors ${
    active ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
  }`;

export default function CoursesPage() {
  const [query, setQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<"all" | "beginner" | "intermediate" | "advanced">("all");

  // Every level present in the catalog — derived, not hardcoded.
  const levels = useMemo(() => Array.from(new Set(courses.map((course) => course.level))), []);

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
  }, [query, levelFilter]);

  return (
    <PageEnter>
      <main className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">دوره‌ها</h1>
          <div className="flex flex-wrap gap-2 text-xs">
            <button type="button" aria-pressed={levelFilter === "all"} onClick={() => setLevelFilter("all")} className={chip(levelFilter === "all")}>
              همه سطوح
            </button>
            {levels.map((level) => (
              <button key={level} type="button" aria-pressed={levelFilter === level} onClick={() => setLevelFilter(level)} className={chip(levelFilter === level)}>
                {levelLabels[level] ?? level}
              </button>
            ))}
          </div>
        </div>

        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="جستجو در دوره‌ها… (مثلاً: پایتون، ری‌اکت، الگوریتم)"
          aria-label="جستجو در دوره‌ها"
          className="mb-6 w-full rounded-lg border border-white/10 bg-surface px-4 py-2 text-sm outline-none focus:border-primary/50"
        />

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-surface/70 p-6 text-center text-sm text-muted-foreground">
            دوره‌ای با این مشخصات پیدا نشد. عبارت دیگری را امتحان کن.
          </p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((course, index) => (
              <Reveal key={course.id} delay={Math.min(index, 6) * 0.04}>
                <Link href={`/courses/${course.slug}`}>
                  <Card className="h-full border-white/10 bg-surface/75 transition-all hover:-translate-y-1 hover:border-primary/70 hover:shadow-[0_25px_45px_-25px_rgba(16,185,129,0.75)]">
                    <div className="flex items-center justify-between">
                      <CardTitle>{course.title}</CardTitle>
                      <Badge variant={course.level === "beginner" ? "success" : "info"}>
                        {levelLabels[course.level] ?? course.level}
                      </Badge>
                    </div>
                    <CardBody className="mt-3">{course.description}</CardBody>
                    <p className="mt-4 text-xs text-muted-foreground">
                      {course.lessonCount} درس · {course.durationMinutes} دقیقه
                    </p>
                  </Card>
                </Link>
              </Reveal>
            ))}
          </div>
        )}
      </main>
    </PageEnter>
  );
}
