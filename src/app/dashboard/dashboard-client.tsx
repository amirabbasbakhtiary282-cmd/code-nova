"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { BookOpenCheck, Bookmark, CheckCircle2, ChevronLeft, Dumbbell, Flame, GraduationCap, Lock, NotebookPen, Rocket, Sparkles, Target, Trophy } from "lucide-react";
import { BrandMark } from "@/components/layout/brand";
import { PageIntro } from "@/components/layout/page-intro";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { XP_PER_LEVEL } from "@/features/gamification/achievements";
import { computeDashboardStats } from "@/features/gamification/stats";
import { buildDailyMissions, rankExerciseSuggestions, type MissionKind } from "@/features/gamification/missions";
import { exerciseHrefFor, type LessonExerciseItem } from "@/content/courses";
import { courses } from "@/content/courses/courses";
import { useUserProgress } from "@/features/progress/hooks";

interface NextStepCard {
  title: string;
  pathTitle: string;
  href: string;
  reason: string;
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

export default function DashboardClient({ exercises, onboardingPrompt, nextStep, novaVerseEnabled = false }: {
  exercises: LessonExerciseItem[];
  onboardingPrompt: boolean;
  nextStep: NextStepCard | null;
  novaVerseEnabled?: boolean;
}) {
  const { data: session } = useSession();
  const progress = useUserProgress();
  const stats = computeDashboardStats(progress);
  const { activity, courses: courseStats, continueLearning, achievements, recentAttempts } = stats;

  const focusCourseSlug = nextStep?.href.startsWith("/courses/")
    ? nextStep.href.slice("/courses/".length)
    : (stats.courses.find((course) => course.percent > 0 && course.percent < 100)?.courseSlug
      ?? stats.recentAttempts.find((attempt) => !attempt.passed)?.courseSlug
      ?? null);
  const suggestedExercises = rankExerciseSuggestions(exercises, progress, focusCourseSlug, 4);
  const missions = buildDailyMissions(progress, new Date(), {
    nextLessonHref: continueLearning[0] ? `/learn/${continueLearning[0].courseSlug}/${continueLearning[0].lessonSlug}` : "/courses",
  });
  const unlockedCount = achievements.filter((item) => item.unlocked).length;
  const bookmarks = (progress.bookmarks ?? []).filter((item) => item.kind === "bookmark");
  const inProgress = continueLearning.filter((item) => item.status === "in_progress");
  const resumeTargets = inProgress.length > 0 ? inProgress : continueLearning.slice(0, 3);
  const courseTitle = (slug: string) => courses.find((course) => course.slug === slug)?.title ?? slug;
  const displayName = session?.user?.name || session?.user?.email || "یادگیرنده";
  const missionIcons: Record<MissionKind, typeof Flame> = {
    study: Flame,
    lesson: BookOpenCheck,
    exercise: Dumbbell,
    quiz: Trophy,
    note: NotebookPen,
  };

  return (
    <main className="page-container">
      <section className="gradient-card mb-6 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[1.75rem] border border-primary/25 bg-primary/10">
              <BrandMark size={48} />
            </span>
            <div>
              <p className="eyebrow mb-1">فضای شخصی یادگیری</p>
              <h1 className="page-title">داشبورد یادگیری</h1>
              <p className="mt-2 text-sm text-muted-foreground">خوش آمدی، {displayName}؛ مسیرت را از همین‌جا ادامه بده.</p>
            </div>
          </div>
          <ButtonLink href="/profile" variant="outline" size="sm">پروفایل من</ButtonLink>
        </div>
      </section>

      {onboardingPrompt ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] border border-primary/30 bg-primary/5 p-4">
          <div className="flex min-w-0 items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">پروفایل یادگیری‌ات را کامل کن</p>
              <p className="mt-0.5 text-xs leading-6 text-muted-foreground">یک آزمون تعیین سطح و چند انتخاب کوتاه؛ کدنوا مسیر درست را پیشنهاد می‌دهد. کاملاً اختیاری است.</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <ButtonLink href="/onboarding" size="sm">شروع <ChevronLeft className="h-4 w-4" aria-hidden /></ButtonLink>
          </div>
        </div>
      ) : null}

      {nextStep ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] border border-primary/30 bg-primary/5 p-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="rounded-[1.75rem] border border-primary/25 bg-primary/10 p-2.5"><Rocket className="h-5 w-5 text-primary" aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">گام بعدی — «{nextStep.pathTitle}»</p>
              <p className="mt-0.5 text-base font-extrabold text-foreground">{nextStep.title}</p>
              <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{nextStep.reason} پیشرفت: {nextStep.completedLessons}/{nextStep.totalLessons} درس.</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <ButtonLink href={nextStep.href} size="sm">ادامه دادن <ChevronLeft className="h-4 w-4" aria-hidden /></ButtonLink>
            <Link href="/path" className="text-[11px] font-semibold text-primary hover:underline">مشاهده‌ی مسیر کامل</Link>
          </div>
        </div>
      ) : null}

      <PageIntro
        eyebrow="وضعیت فعلی"
        title="پیشرفت تو، در یک نگاه"
        description="امتیازها فقط از فعالیت واقعی ثبت‌شده می‌آیند؛ درس، تمرین، آزمون و پروژه."
      />

      <Card className="mb-6 border-primary/25 bg-primary/5">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-[1.75rem] border border-primary/25 bg-primary/10">
              <GraduationCap className="h-7 w-7 text-primary" aria-hidden />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">سطح یادگیری تو</p>
              <p className="mt-1 text-2xl font-extrabold text-primary">سطح {activity.level}</p>
              <p className="mt-1 text-xs text-muted-foreground">{activity.xp} امتیاز تجربه</p>
            </div>
          </div>
          <div className="min-w-52 flex-1 sm:max-w-md">
            <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>پیشرفت تا سطح {activity.level + 1}</span><span dir="ltr">{activity.xpIntoLevel} / {XP_PER_LEVEL}</span>
            </div>
            <Progress value={Math.round((activity.xpIntoLevel / XP_PER_LEVEL) * 100)} label="پیشرفت تا سطح بعدی" />
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">درس → تمرین → آزمون → پروژه؛ هر گام امتیاز واقعی می‌گیرد.</p>
          </div>
        </div>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "درس‌های کامل‌شده", value: activity.lessonsCompleted, note: `از ${activity.totalLessons} درس`, icon: BookOpenCheck, color: "text-primary" },
          { label: "درصد پیشرفت کل", value: `${activity.completionPercent}%`, note: "پیشرفت کل مسیر", icon: Rocket, color: "text-secondary-accent" },
          { label: "روزهای پیوسته", value: activity.currentStreak, note: "هر روز حتی ۱۰ دقیقه", icon: Flame, color: "text-warning" },
          { label: "آزمون‌های موفق", value: activity.quizzesPassed, note: `${activity.quizzesTaken} تلاش ثبت‌شده`, icon: Trophy, color: "text-warning" },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <stat.icon className={`h-4 w-4 ${stat.color}`} aria-hidden />
            </div>
            <p className={`mt-3 text-3xl font-extrabold tabular-nums ${stat.color}`}>{stat.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{stat.note}</p>
          </Card>
        ))}
      </div>

      {novaVerseEnabled ? (
        <section aria-labelledby="novaverse-entry-title" className="mb-6">
          <div className="gradient-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary" aria-hidden>
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 id="novaverse-entry-title" className="text-sm font-extrabold text-foreground">
                  نواورس — دنیای پیشرفت تو
                </h2>
                <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                  سطح {activity.level} · {activity.xp} XP · مأموریت، باس و لیگ، همه بر پایهٔ فعالیت بررسی‌شده.
                </p>
              </div>
            </div>
            <Link
              href="/novaverse"
              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-4 text-xs font-bold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              ورود به نواورس <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="daily-missions-title" className="mb-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="daily-missions-title" className="flex items-center gap-2 text-base font-extrabold text-foreground">
              <Target className="h-5 w-5 text-primary" aria-hidden /> مأموریت‌های امروز
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              فقط از فعالیت واقعی امروزت پر می‌شوند؛ امتیازشان همان امتیاز درس/تمرین/آزمون است و دوباره شمرده نمی‌شوند.
            </p>
          </div>
          <Badge variant={missions.completedCount === missions.missions.length ? "success" : "primary"}>
            {missions.completedCount} از {missions.missions.length} مأموریت امروز کامل شد
          </Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {missions.missions.map((mission) => {
            const MissionIcon = missionIcons[mission.kind];
            const recommended = missions.recommended?.id === mission.id;
            return (
              <Card key={mission.id} className={`p-4 ${mission.completed ? "border-success/35" : recommended ? "border-primary/40" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${mission.completed ? "border-success/35 bg-success/10 text-success" : "border-primary/25 bg-primary/10 text-primary"}`}>
                    {mission.completed ? <CheckCircle2 className="h-5 w-5" aria-hidden /> : <MissionIcon className="h-5 w-5" aria-hidden />}
                  </span>
                  {recommended ? <Badge variant="primary">پیشنهاد بعدی</Badge> : null}
                </div>
                <p className="mt-3 text-sm font-extrabold leading-6 text-foreground">{mission.title}</p>
                <p className="mt-1 min-h-12 text-[11px] leading-5 text-muted-foreground">{mission.description}</p>
                <div className="mt-3">
                  <Progress value={mission.percent} label={mission.title} />
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{mission.completed ? "امروز انجام شد" : "منتظر فعالیت امروز"}</span>
                    <span dir="ltr">{mission.current}/{mission.target}</span>
                  </div>
                </div>
                {mission.completed ? null : (
                  <ButtonLink href={mission.href} size="sm" variant={recommended ? "primary" : "outline"} className="mt-3 w-full">
                    {mission.cta}
                  </ButtonLink>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="min-w-0 lg:col-span-3">
          <CardTitle className="flex items-center gap-2"><Rocket className="h-4 w-4 text-primary" aria-hidden /> ادامه یادگیری</CardTitle>
          {resumeTargets.length > 0 ? (
            <div className="mt-4 space-y-2">
              {resumeTargets.map((item) => (
                <Link key={`${item.courseSlug}-${item.lessonSlug}`} href={`/learn/${item.courseSlug}/${item.lessonSlug}`} className="flex flex-wrap items-center justify-between gap-2 rounded-[1.35rem] border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-primary transition-colors hover:bg-primary/10">
                  <span>{courseTitle(item.courseSlug)} — ادامه درس</span>
                  <span className="text-[11px] text-muted-foreground">{new Date(item.updatedAt).toLocaleDateString("fa-IR")}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm leading-7 text-muted-foreground">هنوز درسی را شروع نکرده‌ای. <Link href="/courses" className="text-primary underline">از دوره «آشنایی با HTML» شروع کن</Link></p>
          )}

          <div className="mt-6">
            <p className="mb-3 text-xs font-semibold text-muted-foreground">مسیر دوره‌های کدنوا</p>
            <div className="max-h-72 space-y-2 overflow-y-auto pl-1">
              {courseStats.map((course) => (
                <Link key={course.courseSlug} href={`/courses/${course.courseSlug}`} className="block rounded-[1.35rem] border border-border p-3 transition-colors hover:border-primary/30">
                  <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-foreground">{courseTitle(course.courseSlug)}</span>
                    <span className="text-muted-foreground" dir="ltr">{course.percent}% ({course.completedLessons}/{course.totalLessons})</span>
                  </div>
                  <Progress value={course.percent} label={`پیشرفت ${courseTitle(course.courseSlug)}`} />
                </Link>
              ))}
            </div>
          </div>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <CardTitle className="flex items-center gap-2"><BookOpenCheck className="h-4 w-4 text-secondary-accent" aria-hidden /> چیزهایی که نگه داشتی</CardTitle>
          <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
            <Badge variant="info"><Bookmark className="h-3 w-3" aria-hidden />{stats.totalBookmarks} نشانه</Badge>
            <Badge variant="warning">★ {stats.totalFavorites} محبوب</Badge>
            <Badge variant="neutral"><NotebookPen className="h-3 w-3" aria-hidden />{stats.totalNotes} یادداشت</Badge>
          </div>
          {bookmarks.length > 0 ? (
            <div className="mt-4 space-y-2">
              {bookmarks.slice(0, 5).map((item) => (
                <Link key={`${item.courseSlug}:${item.lessonSlug}`} href={`/learn/${item.courseSlug}/${item.lessonSlug}`} className="block truncate rounded-[1.1rem] bg-surface-elevated px-3 py-2 text-xs text-primary hover:underline">
                  {courseTitle(item.courseSlug)} ← {item.lessonSlug}
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-xs leading-6 text-muted-foreground">با دکمه «نشان کن» در صفحه هر درس، درس‌ها را برای مرور بعدی ذخیره کن.</p>
          )}
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-xs font-semibold text-muted-foreground">آخرین آزمون‌ها</p>
            {recentAttempts.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {recentAttempts.map((attempt, index) => <Badge key={`${attempt.createdAt}-${index}`} variant={attempt.passed ? "success" : "neutral"}>{courseTitle(attempt.courseSlug)} · {attempt.percent}٪{attempt.passed ? " ✓" : ""}</Badge>)}
              </div>
            ) : <p className="mt-2 text-xs leading-6 text-muted-foreground">هنوز آزمونی نداده‌ای. انتهای هر درس آزمون هست.</p>}
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><Trophy className="h-4 w-4 text-warning" aria-hidden /> نشان‌های پیشرفت</CardTitle>
          <p className="text-xs text-muted-foreground">{unlockedCount} از {achievements.length} نشان باز شده</p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((achievement) => (
            <div key={achievement.id} className={`rounded-[1.35rem] border p-4 transition-colors ${achievement.unlocked ? "border-warning/40 bg-warning/10" : "border-border bg-surface-elevated/45"}`} title={achievement.description}>
              <div className="flex items-start gap-3">
                {achievement.unlocked ? <CheckCircle2 className="h-5 w-5 shrink-0 text-warning" aria-hidden /> : <Lock className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
                <div className="min-w-0">
                  <p className={`text-sm font-bold ${achievement.unlocked ? "text-warning" : "text-foreground"}`}>{achievement.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{achievement.description}</p>
                </div>
              </div>
              {!achievement.unlocked ? (
                <div className="mt-3">
                  <div className="mb-2 flex items-center justify-between text-[10px] text-muted-foreground"><span dir="ltr">{achievement.current} / {achievement.target}</span><span>{achievement.progressPercent}%</span></div>
                  <Progress value={achievement.progressPercent} label={achievement.title} />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>تمرین‌های پیشنهادی</CardTitle>
          <CardBody className="mt-2">بر اساس درس‌های ناتمام تو پیشنهاد شده‌اند.</CardBody>
          <div className="mt-4 flex flex-wrap gap-2">
            {suggestedExercises.length > 0 ? suggestedExercises.map((exercise) => (
              <ButtonLink key={exercise.slug} href={exerciseHrefFor(exercise)} size="sm" variant="outline">{exercise.runnerAvailable ? exercise.title : `${exercise.title} · کد نمایشی`}</ButtonLink>
            )) : <p className="text-sm text-muted-foreground">همه تمرین‌ها را حل کرده‌ای 🎉</p>}
          </div>
        </Card>
        <Card>
          <CardTitle>چطور پیشرفت واقعی بسازیم؟</CardTitle>
          <CardBody className="mt-2 text-xs leading-7">امتیازها فقط از فعالیت واقعی ثبت‌شده می‌آیند: تکمیل درس (+۲۰)، حل تمرین (+۲۵)، قبولی در آزمون متفاوت (+۳۰) و تکمیل کامل یک دوره (+۱۰۰). آزمون‌های هر درس و آزمون پایان دوره را پشت سر بگذار، یادداشت‌های شخصی ذخیره کن و هر روز حتی ۱۰ دقیقه مطالعه کن.</CardBody>
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link href="/exercises" className="text-primary hover:underline">رفتن به تمرین‌ها ←</Link>
            <Link href="/courses" className="text-primary hover:underline">مرور دوره‌ها ←</Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
