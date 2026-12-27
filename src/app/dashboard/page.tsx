"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { BookOpenCheck, Bookmark, CheckCircle2, Flame, GraduationCap, Lock, NotebookPen, Rocket, Sparkles, Trophy } from "lucide-react";
import { Header } from "@/components/layout/header";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { XP_PER_LEVEL } from "@/features/gamification/achievements";
import { computeDashboardStats } from "@/features/gamification/stats";
import { exerciseHrefFor, lessonExercises } from "@/content/courses";
import { courses } from "@/content/courses/courses";
import { useUserProgress } from "@/features/progress/hooks";

export default function DashboardPage() {
  const progress = useUserProgress();
  const stats = computeDashboardStats(progress);
  const { activity, courses: courseStats, continueLearning, achievements, recentAttempts } = stats;

  const suggestedExercises = lessonExercises
    .filter((exercise) => !progress.exercises[exercise.slug]?.completed)
    .slice(0, 4);

  const unlockedCount = achievements.filter((item) => item.unlocked).length;
  const bookmarks = (progress.bookmarks ?? []).filter((item) => item.kind === "bookmark");
  const inProgress = continueLearning.filter((item) => item.status === "in_progress");
  const resumeTargets = inProgress.length > 0 ? inProgress : continueLearning.slice(0, 3);
  const courseTitle = (slug: string) => courses.find((course) => course.slug === slug)?.title ?? slug;

  return (
    <>
      <Header />
      <motion.main initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-6xl px-4 py-16">
        <h1 className="mb-8 text-3xl font-bold">داشبورد یادگیری</h1>

        {/* Level + XP */}
        <Card className="mb-6 border-primary/25 bg-gradient-to-br from-primary/15 via-surface/80 to-surface/70">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/30 bg-primary/15">
                <GraduationCap className="h-8 w-8 text-primary" aria-hidden />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">سطح یادگیری تو</p>
                <p className="text-2xl font-extrabold text-primary">سطح {activity.level}</p>
                <p className="text-xs text-muted-foreground">{activity.xp} امتیاز تجربه</p>
              </div>
            </div>
            <div className="min-w-52 flex-1 sm:max-w-xs">
              <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>پیشرفت تا سطح {activity.level + 1}</span>
                <span>{activity.xpIntoLevel} / {XP_PER_LEVEL}</span>
              </div>
              <Progress value={Math.round((activity.xpIntoLevel / XP_PER_LEVEL) * 100)} />
              <p className="mt-2 text-[11px] text-muted-foreground">
                درست‌مثل مسیر یک مهندس واقعی: درس → تمرین → آزمون → پروژه.
              </p>
            </div>
          </div>
        </Card>

        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <Card className="border-white/10 bg-surface/75">
            <p className="text-xs text-muted-foreground">درس‌های کامل‌شده</p>
            <p className="mt-2 text-2xl font-extrabold text-primary"><AnimatedCounter value={activity.lessonsCompleted} /></p>
            <p className="text-[11px] text-muted-foreground">از {activity.totalLessons} درس</p>
          </Card>
          <Card className="border-white/10 bg-surface/75">
            <p className="text-xs text-muted-foreground">درصد پیشرفت کل</p>
            <p className="mt-2 text-2xl font-extrabold text-secondary-accent"><AnimatedCounter value={activity.completionPercent} suffix="%" /></p>
          </Card>
          <Card className="border-white/10 bg-surface/75">
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><Flame className="h-3.5 w-3.5 text-warning" aria-hidden /> روزهای پیوسته</p>
            <p className="mt-2 text-2xl font-extrabold"><AnimatedCounter value={activity.currentStreak} /></p>
          </Card>
          <Card className="border-white/10 bg-surface/75">
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><Trophy className="h-3.5 w-3.5 text-warning" aria-hidden /> آزمون‌های موفق</p>
            <p className="mt-2 text-2xl font-extrabold"><AnimatedCounter value={activity.quizzesPassed} /></p>
            <p className="text-[11px] text-muted-foreground">{activity.quizzesTaken} تلاش ثبت‌شده</p>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* ادامه یادگیری + مسیر */}
          <Card className="border-white/10 bg-surface/75 lg:col-span-3">
            <CardTitle className="flex items-center gap-2">
              <Rocket className="h-4 w-4 text-primary" aria-hidden />
              ادامه یادگیری
            </CardTitle>
            {resumeTargets.length > 0 ? (
              <div className="mt-3 space-y-2">
                {resumeTargets.map((item) => (
                  <Link
                    key={`${item.courseSlug}-${item.lessonSlug}`}
                    href={`/learn/${item.courseSlug}/${item.lessonSlug}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary transition-colors hover:bg-primary/10"
                  >
                    <span>{courseTitle(item.courseSlug)} — ادامه درس</span>
                    <span className="text-[11px] text-muted-foreground">{new Date(item.updatedAt).toLocaleDateString("fa-IR")}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                هنوز درسی را شروع نکرده‌ای.{" "}
                <Link href="/courses" className="text-primary underline">از دوره «آشنایی با HTML» شروع کن</Link>
              </p>
            )}

            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">مسیر دوره‌های کدنوا</p>
              <div className="max-h-64 space-y-2 overflow-y-auto pl-1">
                {courseStats.map((course) => (
                  <Link key={course.courseSlug} href={`/courses/${course.courseSlug}`} className="block rounded-lg border border-white/5 p-2 transition-colors hover:border-primary/30">
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-foreground">{courseTitle(course.courseSlug)}</span>
                      <span className="text-muted-foreground">{course.percent}% ({course.completedLessons}/{course.totalLessons})</span>
                    </div>
                    <Progress value={course.percent} />
                  </Link>
                ))}
              </div>
            </div>
          </Card>

          {/* نشانه‌ها و یادداشت‌ها */}
          <Card className="border-white/10 bg-surface/75 lg:col-span-2">
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-secondary-accent" aria-hidden />
              چیزهایی که نگه داشتی
            </CardTitle>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              <Badge variant="info"><Bookmark className="ml-1 inline h-3 w-3" aria-hidden />{stats.totalBookmarks} نشانه</Badge>
              <Badge variant="warning">★ {stats.totalFavorites} محبوب</Badge>
              <Badge variant="neutral"><NotebookPen className="ml-1 inline h-3 w-3" aria-hidden />{stats.totalNotes} یادداشت</Badge>
            </div>
            {bookmarks.length > 0 ? (
              <div className="mt-3 space-y-1.5">
                {bookmarks.slice(0, 5).map((item) => (
                  <Link
                    key={`${item.courseSlug}:${item.lessonSlug}`}
                    href={`/learn/${item.courseSlug}/${item.lessonSlug}`}
                    className="block truncate text-xs text-primary hover:underline"
                  >
                    {courseTitle(item.courseSlug)} ← {item.lessonSlug}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">با دکمه «نشان کن» در صفحه هر درس، درس‌ها را برای مرور بعدی ذخیره کن.</p>
            )}

            <div className="mt-4 border-t border-white/10 pt-3">
              <p className="text-xs font-semibold text-muted-foreground">آخرین آزمون‌ها</p>
              {recentAttempts.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recentAttempts.map((attempt, index) => (
                    <Badge key={`${attempt.createdAt}-${index}`} variant={attempt.passed ? "success" : "neutral"}>
                      {courseTitle(attempt.courseSlug)} · {attempt.percent}٪{attempt.passed ? " ✓" : ""}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">هنوز آزمونی نداده‌ای. انتهای هر درس آزمون هست.</p>
              )}
            </div>
          </Card>
        </div>

        {/* نشان‌ها */}
        <Card className="mt-6 border-white/10 bg-surface/75">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-warning" aria-hidden />
              نشان‌های پیشرفت
            </CardTitle>
            <p className="text-xs text-muted-foreground">{unlockedCount} از {achievements.length} نشان باز شده</p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((achievement) => (
              <div
                key={achievement.id}
                className={`rounded-xl border p-3 transition-colors ${
                  achievement.unlocked ? "border-warning/40 bg-warning/10" : "border-white/5 bg-surface-elevated/50"
                }`}
                title={achievement.description}
              >
                <div className="flex items-center gap-2">
                  {achievement.unlocked ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-warning" aria-hidden />
                  ) : (
                    <Lock className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${achievement.unlocked ? "text-warning" : "text-foreground"}`}>{achievement.title}</p>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">{achievement.description}</p>
                  </div>
                </div>
                {!achievement.unlocked ? (
                  <div className="mt-2">
                    <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{achievement.current} / {achievement.target}</span>
                      <span>{achievement.progressPercent}%</span>
                    </div>
                    <Progress value={achievement.progressPercent} />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </Card>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Card className="border-white/10 bg-surface/75">
            <CardTitle>تمرین‌های پیشنهادی</CardTitle>
            <CardBody className="mt-2">بر اساس درس‌های ناتمام تو پیشنهاد شده‌اند.</CardBody>
            <div className="mt-4 flex flex-wrap gap-2">
              {suggestedExercises.length > 0 ? (
                suggestedExercises.map((exercise) => (
                  <Link key={exercise.slug} href={exerciseHrefFor(exercise)} className="rounded-lg border border-primary/25 px-3 py-2 text-xs text-primary hover:bg-primary/10">
                    {exercise.runnerAvailable ? exercise.title : `${exercise.title} · کد نمایشی`}
                  </Link>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">همه تمرین‌ها را حل کرده‌ای 🎉</p>
              )}
            </div>
          </Card>

          <Card className="border-white/10 bg-surface/75">
            <CardTitle>چطور پیشرفت واقعی بسازیم؟</CardTitle>
            <CardBody className="mt-2 text-xs leading-relaxed text-muted-foreground">
              امتیازها فقط از فعالیت واقعی ثبت‌شده می‌آیند: تکمیل درس (+۲۰)، حل تمرین (+۲۵)، قبولی در آزمون متفاوت (+۳۰)
              و تکمیل کامل یک دوره (+۱۰۰). آزمون‌های هر درس و آزمون پایان دوره را پشت سر بگذار، یادداشت‌های شخصی ذخیره کن
              و هر روز حتی ۱۰ دقیقه — پشت سر هم — مطالعه کن تا نشان‌های استمرار را بگیری.
            </CardBody>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/exercises" className="inline-block text-sm text-primary">رفتن به تمرین‌ها ←</Link>
              <Link href="/courses" className="inline-block text-sm text-primary">مرور دوره‌ها ←</Link>
            </div>
          </Card>
        </div>
      </motion.main>
    </>
  );
}
