"use client";

import { useMemo, useState } from "react";
import { PageIntro } from "@/components/layout/page-intro";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { exerciseHrefFor, type LessonExerciseItem } from "@/content/courses";
import type { Course } from "@/types";
import { useExerciseProgress, useUserProgress } from "@/features/progress/hooks";

const levelLabels: Record<"beginner" | "intermediate" | "advanced", string> = {
  beginner: "مقدماتی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

function ExerciseCard({ exercise, courses }: { exercise: LessonExerciseItem; courses: Course[] }) {
  const { completed } = useExerciseProgress(exercise.slug);
  const course = courses.find((item) => item.slug === exercise.courseSlug);

  return (
    <Card className="flex h-full flex-col transition-colors hover:border-primary/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-2 text-xs font-semibold text-primary">{course?.title ?? exercise.courseSlug}</p>
          <CardTitle>{exercise.title}</CardTitle>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={completed ? "success" : "warning"}>{completed ? "حل شده" : "حل نشده"}</Badge>
          <Badge variant={exercise.level === "beginner" ? "info" : "neutral"}>{levelLabels[exercise.level]}</Badge>
        </div>
      </div>
      <CardBody className="mt-3 flex-1">{exercise.description}</CardBody>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs text-muted-foreground">{exercise.runnerAvailable ? "اجرای مرورگر" : "مطالعه و راهنما"}</span>
        <ButtonLink href={exerciseHrefFor(exercise)} size="sm" variant="outline">
          {exercise.runnerAvailable ? "حل در آزمایشگاه مرورگر ←" : "مشاهده کد و راهنمای تمرین ←"}
        </ButtonLink>
      </div>
    </Card>
  );
}

export function ExercisesClient({ courses, exercises }: { courses: Course[]; exercises: LessonExerciseItem[] }) {
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "solved" | "unsolved">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | "easy" | "challenge">("all");
  const [query, setQuery] = useState("");
  const progress = useUserProgress();

  const coursesWithExercises = useMemo(
    () => courses.filter((course) => exercises.some((exercise) => exercise.courseSlug === course.slug)),
    [courses, exercises],
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    return exercises.filter((item) => {
      if (courseFilter !== "all" && item.courseSlug !== courseFilter) return false;
      if (difficultyFilter !== "all" && item.difficulty !== difficultyFilter) return false;
      if (q && !item.title.includes(q) && !item.description.includes(q)) return false;
      if (statusFilter === "all") return true;
      const solved = Boolean(progress.exercises[item.slug]?.completed);
      return statusFilter === "solved" ? solved : !solved;
    });
  }, [courseFilter, statusFilter, difficultyFilter, query, progress.exercises, exercises]);

  return (
    <main className="page-container">
      <PageIntro
        eyebrow="یادگیری عملی"
        title="تمرین‌ها"
        description="تمرین‌های کوچک و چالش‌های ترکیبی را حل کن؛ نتیجه و پیشرفت تو ثبت می‌شود."
        actions={<Badge variant="primary">{filtered.length} تمرین</Badge>}
      />

      <section className="surface-card mb-6 space-y-5 p-4 sm:p-5" aria-label="فیلتر تمرین‌ها">
        <div>
          <label htmlFor="exercise-search" className="mb-2 block text-sm font-semibold text-foreground">جست‌وجو در تمرین‌ها</label>
          <input
            id="exercise-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجو در عنوان و توضیح تمرین‌ها…"
            aria-label="جستجو در تمرین‌ها"
            className="field"
          />
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">دوره</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={courseFilter === "all"} onClick={() => setCourseFilter("all")} className="chip">همه دوره‌ها</button>
              {coursesWithExercises.map((course) => (
                <button key={course.slug} type="button" aria-pressed={courseFilter === course.slug} onClick={() => setCourseFilter(course.slug)} className="chip">{course.title}</button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">وضعیت</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={statusFilter === "all"} onClick={() => setStatusFilter("all")} className="chip">همه</button>
                <button type="button" aria-pressed={statusFilter === "solved"} onClick={() => setStatusFilter("solved")} className="chip">حل‌شده</button>
                <button type="button" aria-pressed={statusFilter === "unsolved"} onClick={() => setStatusFilter("unsolved")} className="chip">حل‌نشده</button>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">سطح چالش</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={difficultyFilter === "all"} onClick={() => setDifficultyFilter("all")} className="chip">همه</button>
                <button type="button" aria-pressed={difficultyFilter === "easy"} onClick={() => setDifficultyFilter("easy")} className="chip">ساده</button>
                <button type="button" aria-pressed={difficultyFilter === "challenge"} onClick={() => setDifficultyFilter("challenge")} className="chip">چالش</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="surface-card p-8 text-center sm:p-12">
          <h2 className="text-lg font-bold text-foreground">تمرینی با این فیلترها پیدا نشد</h2>
          <p className="mt-2 text-sm text-muted-foreground">فیلترها را تغییر بده یا عبارت دیگری را جست‌وجو کن.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((exercise) => <ExerciseCard key={exercise.id} exercise={exercise} courses={courses} />)}
        </div>
      )}
    </main>
  );
}
