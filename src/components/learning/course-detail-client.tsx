"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
    <motion.main initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="text-3xl font-bold">{courseTitle}</h1>
      <p className="mt-3 text-muted-foreground">{courseDescription}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Badge variant={course.runnerAvailability === "browser" ? "success" : "warning"}>
          {course.runnerAvailability === "browser" ? "آزمایشگاه مرورگر فعال" : "کدها نمایشی‌اند؛ Runner این زبان فعال نیست"}
        </Badge>
        <Badge variant="neutral">{course.lessonCount} درس · {course.durationMinutes} دقیقه</Badge>
      </div>

      {course.finalProject ? (
        <Card className="mt-6 border-primary/25 bg-surface/75">
          <CardTitle>پروژه پایانی: {course.finalProject.title}</CardTitle>
          <CardBody className="mt-2">{course.finalProject.brief}</CardBody>
          <h2 className="mt-4 text-sm font-semibold">الزامات</h2>
          <ul className="mt-2 list-disc space-y-2 pr-5 text-sm text-muted-foreground">
            {course.finalProject.requirements.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <h2 className="mt-4 text-sm font-semibold">موارد تحویلی</h2>
          <ul className="mt-2 list-disc space-y-2 pr-5 text-sm text-muted-foreground">
            {course.finalProject.deliverables.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </Card>
      ) : null}

      {course.nextCourseSlug ? (
        <p className="mt-4 text-sm text-muted-foreground">
          مسیر پیشنهادی بعدی: <Link className="text-primary hover:underline" href={`/courses/${course.nextCourseSlug}`}>{nextCourseTitle ?? course.nextCourseSlug}</Link>
        </p>
      ) : null}

      <div className="mt-6 rounded-xl border border-white/10 bg-surface/70 p-4">
        <div className="mb-2 flex items-center justify-between text-sm text-muted-foreground">
          <span>پیشرفت دوره</span>
          <span>
            {progress.completedLessons} / {progress.totalLessons}
          </span>
        </div>
        <Progress value={progress.percent} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => setUnlockAll((prev) => !prev)}>
          {unlockAll ? "بازگشت به حالت قفل" : "برای دمو باز کن"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            lessons.forEach((lesson) => progress.markComplete(lesson.slug));
          }}
        >
          علامت‌گذاری همه به‌عنوان خوانده‌شده
        </Button>
        {lockedHint ? <p className="text-xs text-warning">{lockedHint}</p> : null}
      </div>

      <div className="mt-8">
        <input
          type="search"
          value={lessonQuery}
          onChange={(event) => setLessonQuery(event.target.value)}
          placeholder="جستجو در درس‌های این دوره…"
          aria-label="جستجو در درس‌های دوره"
          className="w-full rounded-lg border border-white/10 bg-surface px-4 py-2 text-sm outline-none focus:border-primary/50"
        />
      </div>

      <div className="mt-4 space-y-3">
        {visibleLessons.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-surface/70 p-6 text-center text-sm text-muted-foreground">
            درسی با این عبارت پیدا نشد.
          </p>
        ) : null}
        {visibleLessons.map((lesson) => {
          const globalIndex = lessons.findIndex((item) => item.id === lesson.id);
          const isCompleted = progress.completedSet.has(lesson.slug);
          const prev = lessons[globalIndex - 1];
          const prevCompleted = globalIndex === 0 || (prev ? progress.completedSet.has(prev.slug) : true);
          const locked = !prevCompleted && !unlockAll;
          const status = isCompleted ? "کامل" : locked ? "قفل" : "در حال";

          return (
            <Card key={lesson.id} className="border-white/10 bg-surface/75">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>
                    {lesson.order}. {lesson.title}
                  </CardTitle>
                  <CardBody className="mt-1">{lesson.durationMinutes} دقیقه</CardBody>
                </div>

                <div className="flex items-center gap-3">
                  <Badge variant={isCompleted ? "success" : locked ? "warning" : "info"}>{status}</Badge>
                  {locked ? (
                    <button
                      type="button"
                      onClick={() => setLockedHint("ابتدا درس قبلی را کامل کن")}
                      className="rounded-lg border border-white/10 px-3 py-2 text-xs text-muted-foreground"
                    >
                      🔒 قفل
                    </button>
                  ) : (
                    <Link
                      href={`/learn/${courseSlug}/${lesson.slug}`}
                      className="rounded-lg border border-primary/30 px-3 py-2 text-xs text-primary transition-colors hover:bg-primary/10"
                    >
                      ورود به درس
                    </Link>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {finalExamQuestions.length > 0 ? (
        <QuizPanel quizType="course" courseSlug={courseSlug} questions={finalExamQuestions} />
      ) : null}
    </motion.main>
  );
}
