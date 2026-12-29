"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Lock, Search } from "lucide-react";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { QuizPanel } from "@/components/learning/quiz-panel";
import { useCourseProgress } from "@/features/progress/hooks";
import type { Course, Lesson, PublicQuizQuestion } from "@/types";

interface CourseDetailClientProps {
  course: Course;
  lessons: Lesson[];
  nextCourseTitle?: string;
  finalExamQuestions?: PublicQuizQuestion[];
}

export function CourseDetailClient({ course, lessons, nextCourseTitle, finalExamQuestions = [] }: CourseDetailClientProps) {
  const { slug: courseSlug, title: courseTitle, description: courseDescription } = course;
  const [unlockAll, setUnlockAll] = useState(false);
  const [lockedHint, setLockedHint] = useState<string>("");
  const [lessonQuery, setLessonQuery] = useState("");
  const lessonSlugs = lessons.map((lesson) => lesson.slug);
  const visibleLessons = lessons.filter((lesson) => {
    const q = lessonQuery.trim();
    if (!q) return true;
    return lesson.title.includes(q) || String(lesson.order).includes(q);
  });
  const progress = useCourseProgress(courseSlug, lessonSlugs);

  return (
    <main className="page-container">
      <Breadcrumb items={[{ href: "/courses", label: "دوره‌ها" }, { label: courseTitle }]} />

      <section className="gradient-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="eyebrow">مسیر یادگیری</p>
            <h1 className="page-title">{courseTitle}</h1>
            <p className="mt-3 text-sm leading-8 text-muted-foreground sm:text-base">{courseDescription}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge variant={course.runnerAvailability === "browser" ? "success" : "warning"}>
                {course.runnerAvailability === "browser" ? "آزمایشگاه مرورگر فعال" : "کدها نمایشی‌اند؛ Runner این زبان فعال نیست"}
              </Badge>
              <Badge variant="neutral">{course.lessonCount} درس · {course.durationMinutes} دقیقه</Badge>
            </div>
          </div>
          <div className="w-full min-w-52 sm:w-64">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>پیشرفت دوره</span><span dir="ltr">{progress.completedLessons} / {progress.totalLessons}</span>
            </div>
            <Progress value={progress.percent} label={`پیشرفت دوره ${courseTitle}`} />
            <p className="mt-2 text-[11px] text-muted-foreground">{progress.percent}% کامل شده</p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-5">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">درس‌های این دوره</CardTitle>
                <CardBody className="mt-1 text-xs">ترتیب را دنبال کن تا درس بعدی باز شود.</CardBody>
              </div>
              <Badge variant="neutral">{visibleLessons.length} از {lessons.length} درس</Badge>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setUnlockAll((prev) => !prev)}>
                {unlockAll ? "بازگشت به حالت قفل" : "برای دمو باز کن"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { lessons.forEach((lesson) => progress.markComplete(lesson.slug)); }}
              >
                علامت‌گذاری همه به‌عنوان خوانده‌شده
              </Button>
            </div>
            {lockedHint ? <p role="status" className="mt-3 text-xs text-warning">{lockedHint}</p> : null}

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={lessonQuery}
                onChange={(event) => setLessonQuery(event.target.value)}
                placeholder="جستجو در درس‌های این دوره…"
                aria-label="جستجو در درس‌های دوره"
                className="field pr-10"
              />
            </div>

            <div className="mt-4 space-y-3">
              {visibleLessons.length === 0 ? (
                <p className="rounded-[1.35rem] border border-border bg-surface-elevated p-6 text-center text-sm text-muted-foreground">درسی با این عبارت پیدا نشد.</p>
              ) : null}
              {visibleLessons.map((lesson) => {
                const globalIndex = lessons.findIndex((item) => item.id === lesson.id);
                const isCompleted = progress.completedSet.has(lesson.slug);
                const prev = lessons[globalIndex - 1];
                const prevCompleted = globalIndex === 0 || (prev ? progress.completedSet.has(prev.slug) : true);
                const locked = !prevCompleted && !unlockAll;
                const status = isCompleted ? "کامل" : locked ? "قفل" : "در حال";

                return (
                  <div key={lesson.id} className="rounded-[1.35rem] border border-border bg-surface-elevated/45 p-4 transition-colors hover:border-primary/30">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {isCompleted ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden /> : locked ? <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
                          <CardTitle className="text-base">{lesson.order}. {lesson.title}</CardTitle>
                        </div>
                        <CardBody className="mt-1 text-xs">{lesson.durationMinutes} دقیقه</CardBody>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Badge variant={isCompleted ? "success" : locked ? "warning" : "info"}>{status}</Badge>
                        {locked ? (
                          <Button variant="outline" size="sm" onClick={() => setLockedHint("ابتدا درس قبلی را کامل کن")}>قفل</Button>
                        ) : (
                          <ButtonLink href={`/learn/${courseSlug}/${lesson.slug}`} size="sm" variant="outline">ورود به درس</ButtonLink>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          {course.finalProject?.title ? (
            <Card className="border-primary/25 bg-primary/5">
              <p className="eyebrow">پروژه پایانی</p>
              <CardTitle>{course.finalProject.title}</CardTitle>
              <CardBody className="mt-2">{course.finalProject.brief}</CardBody>
              <h3 className="mt-5 text-sm font-semibold text-foreground">الزامات</h3>
              <ul className="mt-2 list-disc space-y-2 pr-5 text-xs leading-6 text-muted-foreground">
                {course.finalProject.requirements.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <h3 className="mt-5 text-sm font-semibold text-foreground">موارد تحویلی</h3>
              <ul className="mt-2 list-disc space-y-2 pr-5 text-xs leading-6 text-muted-foreground">
                {course.finalProject.deliverables.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </Card>
          ) : null}

          {course.nextCourseSlug ? (
            <Card className="p-5">
              <p className="text-xs text-muted-foreground">مسیر پیشنهادی بعدی</p>
              <Link className="mt-2 block text-sm font-semibold leading-6 text-primary hover:underline" href={`/courses/${course.nextCourseSlug}`}>
                {nextCourseTitle ?? course.nextCourseSlug} ←
              </Link>
            </Card>
          ) : null}
        </aside>
      </div>

      {finalExamQuestions.length > 0 ? <QuizPanel quizType="course" courseSlug={courseSlug} questions={finalExamQuestions} /> : null}
    </main>
  );
}
