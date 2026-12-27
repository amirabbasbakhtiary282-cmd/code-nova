"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { courses } from "@/content/courses/courses";
import { exerciseHrefFor, lessonExercises } from "@/content/courses";
import { useExerciseProgress, useUserProgress } from "@/features/progress/hooks";

const levelLabels: Record<"beginner" | "intermediate" | "advanced", string> = {
  beginner: "مقدماتی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

function ExerciseCard({
  title,
  description,
  level,
  slug,
  courseSlug,
  lessonSlug,
  runnerAvailable,
}: {
  title: string;
  description: string;
  level: "beginner" | "intermediate" | "advanced";
  slug: string;
  courseSlug: string;
  lessonSlug: string;
  runnerAvailable: boolean;
}) {
  const { completed } = useExerciseProgress(slug);
  const course = courses.find((item) => item.slug === courseSlug);

  return (
    <Card className="border-white/10 bg-surface/75 transition-all hover:-translate-y-1 hover:border-primary/50">
      <div className="flex items-center justify-between gap-3">
        <CardTitle>{title}</CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant={completed ? "success" : "warning"}>{completed ? "حل شده" : "حل نشده"}</Badge>
          <Badge variant={level === "beginner" ? "info" : "neutral"}>{levelLabels[level]}</Badge>
        </div>
      </div>
      <CardBody className="mt-2">{description}</CardBody>
      <p className="mt-2 text-xs text-muted-foreground">دوره: {course?.title ?? courseSlug}</p>
      <Link href={exerciseHrefFor({ runnerAvailable, slug, courseSlug, lessonSlug })} className="mt-3 inline-block text-sm text-primary">
        {runnerAvailable ? "حل در آزمایشگاه مرورگر ←" : "مشاهده کد و راهنمای تمرین ←"}
      </Link>
    </Card>
  );
}

export default function ExercisesPage() {
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "solved" | "unsolved">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | "easy" | "challenge">("all");
  const [query, setQuery] = useState("");
  const progress = useUserProgress();

  // Course chips are derived from content, not hardcoded.
  const coursesWithExercises = useMemo(
    () => courses.filter((course) => lessonExercises.some((exercise) => exercise.courseSlug === course.slug)),
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    return lessonExercises.filter((item) => {
      if (courseFilter !== "all" && item.courseSlug !== courseFilter) return false;
      if (difficultyFilter !== "all" && item.difficulty !== difficultyFilter) return false;
      if (q && !item.title.includes(q) && !item.description.includes(q)) return false;
      if (statusFilter === "all") return true;
      const solved = Boolean(progress.exercises[item.slug]?.completed);
      return statusFilter === "solved" ? solved : !solved;
    });
  }, [courseFilter, statusFilter, difficultyFilter, query, progress.exercises]);

  const chip = (active: boolean) =>
    `inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 transition-colors ${
      active ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
    }`;

  return (
    <>
      <Header />
      <motion.main initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">تمرین‌ها</h1>
          <div className="flex flex-wrap gap-2 text-xs">
            <button type="button" aria-pressed={courseFilter === "all"} onClick={() => setCourseFilter("all")} className={chip(courseFilter === "all")}>
              همه دوره‌ها
            </button>
            {coursesWithExercises.map((course) => (
              <button key={course.slug} type="button" aria-pressed={courseFilter === course.slug} onClick={() => setCourseFilter(course.slug)} className={chip(courseFilter === course.slug)}>
                {course.title}
              </button>
            ))}
          </div>
        </div>

        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="جستجو در عنوان و توضیح تمرین‌ها…"
          aria-label="جستجو در تمرین‌ها"
          className="mb-4 w-full rounded-lg border border-white/10 bg-surface px-4 py-2 text-sm outline-none focus:border-primary/50"
        />

        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex gap-2">
            <button type="button" aria-pressed={statusFilter === "all"} onClick={() => setStatusFilter("all")} className={chip(statusFilter === "all")}>همه</button>
            <button type="button" aria-pressed={statusFilter === "solved"} onClick={() => setStatusFilter("solved")} className={chip(statusFilter === "solved")}>حل‌شده</button>
            <button type="button" aria-pressed={statusFilter === "unsolved"} onClick={() => setStatusFilter("unsolved")} className={chip(statusFilter === "unsolved")}>حل‌نشده</button>
          </div>
          <span className="text-muted-foreground">|</span>
          <div className="flex gap-2">
            <button type="button" aria-pressed={difficultyFilter === "all"} onClick={() => setDifficultyFilter("all")} className={chip(difficultyFilter === "all")}>همه‌ی سطح‌ها</button>
            <button type="button" aria-pressed={difficultyFilter === "easy"} onClick={() => setDifficultyFilter("easy")} className={chip(difficultyFilter === "easy")}>تمرین ساده</button>
            <button type="button" aria-pressed={difficultyFilter === "challenge"} onClick={() => setDifficultyFilter("challenge")} className={chip(difficultyFilter === "challenge")}>چالش ترکیبی</button>
          </div>
          <span className="text-muted-foreground">{filtered.length} تمرین</span>
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-surface/70 p-6 text-center text-sm text-muted-foreground">
            تمرینی با این فیلترها پیدا نشد.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((exercise) => (
              <ExerciseCard
                key={exercise.id}
                title={exercise.title}
                description={exercise.description}
                level={exercise.level}
                slug={exercise.slug}
                courseSlug={exercise.courseSlug}
                lessonSlug={exercise.lessonSlug}
                runnerAvailable={exercise.runnerAvailable}
              />
            ))}
          </div>
        )}
      </motion.main>
    </>
  );
}
