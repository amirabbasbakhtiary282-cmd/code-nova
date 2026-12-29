"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { Bell, Bookmark, BookOpenCheck, Check, KeyRound, LogOut, Mail, Map, NotebookPen, ShieldCheck, Sparkles, Trophy, UserRound } from "lucide-react";
import { BrandMark } from "@/components/layout/brand";
import { PageIntro } from "@/components/layout/page-intro";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { computeDashboardStats } from "@/features/gamification/stats";
import { getLastSevenLearningDays } from "@/features/gamification/missions";
import { getLessonsForCourse } from "@/content/courses";
import { courses } from "@/content/courses/courses";
import { useUserProgress } from "@/features/progress/hooks";

export default function ProfileClient({ novaVerseEnabled = false }: { novaVerseEnabled?: boolean }) {
  const { data: session, status } = useSession();
  const progress = useUserProgress();
  const stats = computeDashboardStats(progress);
  const user = session?.user;
  const courseTitle = (slug: string) => courses.find((course) => course.slug === slug)?.title ?? slug;
  const lessonTitle = (courseSlug: string, lessonSlug: string) => getLessonsForCourse(courseSlug)?.find((lesson) => lesson.slug === lessonSlug)?.title ?? lessonSlug;
  const bookmarks = (progress.bookmarks ?? []).filter((item) => item.kind === "bookmark");
  const notes = progress.notes ?? [];
  const weekRhythm = getLastSevenLearningDays(progress);
  const studiedThisWeek = weekRhythm.filter((day) => day.studied).length;
  const unlockedAchievements = stats.achievements.filter((item) => item.unlocked);

  if (status === "loading") {
    return <main className="page-container page-container--narrow"><div className="surface-card h-64 animate-pulse" aria-label="در حال بارگذاری پروفایل" /></main>;
  }

  if (!user) {
    return (
      <main className="page-container page-container--narrow">
        <Alert variant="warning">برای مشاهده پروفایل، وارد حساب کاربری خود شو.</Alert>
        <ButtonLink href="/login" className="mt-4">ورود به حساب</ButtonLink>
      </main>
    );
  }

  return (
    <main className="page-container">
      <PageIntro eyebrow="حساب و یادگیری" title="پروفایل من" description="اطلاعات حساب و خلاصه‌ای از فعالیت واقعی تو در کدنوا." actions={<ButtonLink href="/dashboard" variant="outline" size="sm">رفتن به داشبورد</ButtonLink>} />

      <div className="grid min-w-0 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card className="gradient-card h-fit p-5 text-center sm:p-6">
          <span className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border border-primary/25 bg-primary/10"><BrandMark size={72} /></span>
          <h2 className="mt-4 text-xl font-extrabold text-foreground">{user.name || "یادگیرنده کدنوا"}</h2>
          <p className="mt-2 break-all text-xs text-muted-foreground" dir="ltr">{user.email}</p>
          <Badge variant="success" className="mt-4"><ShieldCheck className="h-3.5 w-3.5" aria-hidden /> حساب فعال</Badge>
          <div className="mt-6 border-t border-border pt-4 text-right">
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><UserRound className="h-4 w-4" aria-hidden /> نام نمایشی</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{user.name || "ثبت نشده"}</p>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><Mail className="h-4 w-4" aria-hidden /> ایمیل</p>
            <p className="mt-1 break-all text-sm text-foreground" dir="ltr">{user.email}</p>
          </div>
          <div className="mt-6 grid gap-2 border-t border-border pt-4">
            <Link href="/onboarding" className="liquid-action liquid-action--sm justify-start"><Sparkles className="h-4 w-4 text-primary" aria-hidden /> پروفایل یادگیری (سطح، اهداف، حذف)</Link>
            <Link href="/path" className="liquid-action liquid-action--sm justify-start"><Map className="h-4 w-4 text-primary" aria-hidden /> مسیر یادگیری من</Link>
            {novaVerseEnabled ? (
              <Link href="/novaverse/profile" className="liquid-action liquid-action--sm justify-start"><Trophy className="h-4 w-4 text-warning" aria-hidden /> پروفایل نواورس</Link>
            ) : null}
          </div>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardTitle className="flex items-center gap-2"><BookOpenCheck className="h-4 w-4 text-primary" aria-hidden /> خلاصه یادگیری</CardTitle>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-[1.35rem] bg-surface-elevated p-4"><p className="text-xs text-muted-foreground">سطح</p><p className="mt-2 text-2xl font-extrabold text-primary">{stats.activity.level}</p></div>
              <div className="rounded-[1.35rem] bg-surface-elevated p-4"><p className="text-xs text-muted-foreground">درس کامل‌شده</p><p className="mt-2 text-2xl font-extrabold text-foreground">{stats.activity.lessonsCompleted}</p></div>
              <div className="rounded-[1.35rem] bg-surface-elevated p-4"><p className="text-xs text-muted-foreground">امتیاز تجربه</p><p className="mt-2 text-2xl font-extrabold text-foreground">{stats.activity.xp}</p></div>
            </div>
            <div className="mt-5"><div className="mb-2 flex justify-between text-xs text-muted-foreground"><span>پیشرفت کل مسیر</span><span>{stats.activity.completionPercent}%</span></div><Progress value={stats.activity.completionPercent} label="پیشرفت کل مسیر" /></div>
            <div className="mt-6 border-t border-border pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground">ریتم مطالعهٔ ۷ روز اخیر</p>
                <span className="text-[11px] text-muted-foreground">{studiedThisWeek} از ۷ روز فعالیت داشتی</span>
              </div>
              <div className="flex flex-wrap gap-2" role="list" aria-label="روزهای مطالعه در هفته اخیر">
                {weekRhythm.map((day) => (
                  <span
                    key={day.dateISO}
                    role="listitem"
                    title={`${day.dateISO} — ${day.studied ? "روز مطالعه" : "بدون فعالیت ثبت‌شده"}`}
                    aria-label={`${day.weekday}${day.isToday ? " (امروز)" : ""}: ${day.studied ? "مطالعه داشتی" : "بدون فعالیت"}`}
                    className={`flex h-11 w-11 flex-col items-center justify-center rounded-full border text-[10px] font-bold ${day.studied ? "border-primary/40 bg-primary/15 text-primary" : "border-border bg-surface-elevated/60 text-muted-foreground"} ${day.isToday ? "ring-2 ring-ring/50 ring-offset-2 ring-offset-background" : ""}`}
                  >
                    {day.studied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <span aria-hidden>·</span>}
                    <span>{day.weekday}</span>
                  </span>
                ))}
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <Trophy className="h-3.5 w-3.5 text-warning" aria-hidden />
                {unlockedAchievements.length > 0
                  ? <>نشان‌های بازشده: {unlockedAchievements.slice(0, 4).map((item) => item.title).join("، ")}{unlockedAchievements.length > 4 ? " و…" : ""}</>
                  : "هنوز نشانی باز نکرده‌ای؛ اولین درس کامل، اولین نشان را می‌آورد."}
              </p>
            </div>
          </Card>

          <Card>
            <CardTitle className="flex items-center gap-2"><Bookmark className="h-4 w-4 text-secondary-accent" aria-hidden /> درس‌های نشانه‌گذاری‌شده</CardTitle>
            {bookmarks.length > 0 ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{bookmarks.map((item) => <Link key={`${item.courseSlug}:${item.lessonSlug}`} href={`/learn/${item.courseSlug}/${item.lessonSlug}`} className="rounded-[1.35rem] border border-border p-3 transition-colors hover:border-primary/40"><p className="text-sm font-semibold text-foreground">{lessonTitle(item.courseSlug, item.lessonSlug)}</p><p className="mt-1 text-xs text-muted-foreground">{courseTitle(item.courseSlug)}</p></Link>)}</div> : <CardBody className="mt-3">هنوز درسی را نشانه‌گذاری نکرده‌ای.</CardBody>}
          </Card>

          <Card>
            <CardTitle className="flex items-center gap-2"><NotebookPen className="h-4 w-4 text-secondary-accent" aria-hidden /> یادداشت‌های شخصی</CardTitle>
            {notes.length > 0 ? <div className="mt-4 space-y-3">{notes.map((note) => <Link key={`${note.courseSlug}:${note.lessonSlug}`} href={`/learn/${note.courseSlug}/${note.lessonSlug}`} className="block rounded-[1.35rem] border border-border p-4 hover:border-primary/40"><p className="text-sm font-semibold text-foreground">{lessonTitle(note.courseSlug, note.lessonSlug)}</p><p className="mt-2 line-clamp-2 text-xs leading-6 text-muted-foreground">{note.body}</p></Link>)}</div> : <CardBody className="mt-3">یادداشتی ذخیره نشده است. از صفحه هر درس می‌توانی اولین یادداشت را بنویسی.</CardBody>}
          </Card>

          <Card>
            <CardTitle className="flex items-center gap-2"><Trophy className="h-4 w-4 text-warning" aria-hidden /> آخرین تلاش‌های آزمون</CardTitle>
            {stats.recentAttempts.length > 0 ? <div className="mt-4 flex flex-wrap gap-2">{stats.recentAttempts.map((attempt, index) => <Badge key={`${attempt.createdAt}-${index}`} variant={attempt.passed ? "success" : "neutral"}>{courseTitle(attempt.courseSlug)} · {attempt.percent}٪</Badge>)}</div> : <CardBody className="mt-3">هنوز آزمونی ثبت نشده است.</CardBody>}
          </Card>

          <Card>
            <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" aria-hidden /> تنظیمات حساب و امنیت</CardTitle>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Link href="/notifications" className="flex items-center gap-3 rounded-[1.35rem] border border-border p-4 transition-colors hover:border-primary/40">
                <Bell className="h-5 w-5 text-primary" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-foreground">تنظیمات اعلان‌ها</p>
                  <p className="mt-1 text-xs text-muted-foreground">دسته‌بندی اعلان‌ها، Push و ساعت سکوت</p>
                </div>
              </Link>
              <Link href="/portfolio" className="flex items-center gap-3 rounded-[1.35rem] border border-border p-4 transition-colors hover:border-primary/40">
                <UserRound className="h-5 w-5 text-primary" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-foreground">حریم خصوصی پروژه‌ها</p>
                  <p className="mt-1 text-xs text-muted-foreground">کنترل عمومی یا خصوصی بودن هر پروژه</p>
                </div>
              </Link>
            </div>
            <div className="mt-4 rounded-[1.35rem] bg-surface-elevated p-4">
              <p className="text-xs leading-6 text-muted-foreground">
                نشست شما نوعی امن و بدون وضعیت (JWT) است
                {session?.expires ? (
                  <> و تا <span className="font-semibold text-foreground">{new Date(session.expires).toLocaleDateString("fa-IR")}</span> معتبر است</>
                ) : null}.
                خروج از این دستگاه، کوکی نشست را پاک می‌کند. فهرست دستگاه‌های فعال در این
                معماری قابل شمارش نیست؛ در صورت غیرفعال شدن حساب توسط مدیریت، دسترسی در
                درخواست بعدی قطع می‌شود. برای خروج از همه دستگاه‌ها، باید در هر دستگاه
                جداگانه خارج شوید.
              </p>
              <button
                type="button"
                onClick={() => void signOut({ callbackUrl: "/" })}
                className="liquid-action liquid-action--sm mt-3"
              >
                <LogOut className="h-4 w-4" aria-hidden /> خروج از این دستگاه
              </button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
