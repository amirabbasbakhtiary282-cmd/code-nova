import Link from "next/link";
import { BookOpenCheck, Dumbbell, History, Library } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { requireAdminPermission } from "@/server/authz/session";
import { listAdminExercises, listAdminLessons } from "@/server/services/admin-content";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "محتوای آموزشی — پنل مدیریت",
  robots: { index: false, follow: false },
};

/**
 * Content Studio hub: lessons and exercises are real database entities with
 * draft/published status, server-validated editing and an automatic revision
 * history (pre-change snapshots) for every write. Publishing flips the
 * public site; drafts never reach learners.
 */
export default async function AdminContentPage() {
  const actor = await requireAdminPermission("admin:content:view");

  let totals: { lessons: number; lessonDrafts: number; exercises: number; exerciseDrafts: number } | null = null;
  let errorMessage: string | null = null;
  try {
    const [lessons, lessonDrafts, exercises, exerciseDrafts] = await Promise.all([
      listAdminLessons(actor, { page: "1" }),
      listAdminLessons(actor, { status: "draft", page: "1" }),
      listAdminExercises(actor, { page: "1" }),
      listAdminExercises(actor, { status: "draft", page: "1" }),
    ]);
    totals = {
      lessons: lessons.total,
      lessonDrafts: lessonDrafts.total,
      exercises: exercises.total,
      exerciseDrafts: exerciseDrafts.total,
    };
  } catch (error) {
    if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-content] hub counts failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری شمارش محتوا ممکن نشد. دوباره تلاش کنید.";
    }
  }

  const sections = [
    {
      href: "/admin/content/lessons",
      icon: BookOpenCheck,
      title: "درس‌ها",
      description: "ویرایش متن، مثال‌های کد، نکات و اشتباه‌های رایج درس‌ها؛ چرخه پیش‌نویس ← بازبینی ← تأیید ← انتشار.",
      count: totals?.lessons,
      drafts: totals?.lessonDrafts,
    },
    {
      href: "/admin/content/exercises",
      icon: Dumbbell,
      title: "تمرین‌ها",
      description: "ویرایش صورت مسئله، کد شروع، گام‌های حل و راهنما؛ چرخه پیش‌نویس ← بازبینی ← تأیید ← انتشار.",
      count: totals?.exercises,
      drafts: totals?.exerciseDrafts,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="محتوای آموزشی"
        description="درس‌ها و تمرین‌ها موجودیت‌های واقعی پایگاه داده‌اند: ویرایش با اعتبارسنجی سروری، چرخه انتشار پیش‌نویس ← بازبینی ← تأیید ← انتشار با تفکیک مجوز نویسنده و بازبین، و تاریخچه بازبینی خودکار که هر تغییری را برگشت‌پذیر می‌کند."
      />

      {errorMessage ? (
        <Card className="border-error/40 p-4 text-sm text-error" role="alert">
          {errorMessage}
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="group rounded-[1.75rem] border border-border bg-surface p-5 transition-colors hover:border-primary/40 hover:bg-surface-elevated"
          >
            <section.icon className="h-6 w-6 text-primary" aria-hidden />
            <h2 className="mt-3 text-lg font-extrabold text-foreground group-hover:text-primary">{section.title}</h2>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">{section.description}</p>
            {totals ? (
              <p className="mt-3 text-xs text-muted-foreground">
                <span className="font-bold tabular-nums text-foreground">{section.count}</span> آیتم
                {" · "}
                <span className="font-bold tabular-nums text-warning">{section.drafts}</span> پیش‌نویس
              </p>
            ) : null}
          </Link>
        ))}
      </div>

      <Card className="p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <History className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div className="text-sm leading-7 text-muted-foreground">
            <h2 className="font-extrabold text-foreground">تاریخچه بازبینی‌ها</h2>
            <p className="mt-1">
              هر ذخیره یا تغییر وضعیت، محتوای پیشین را در جدول <code dir="ltr">content_revisions</code> ثبت می‌کند و در گزارش عملیات نیز اثر می‌گذارد.
              از صفحه ویرایش هر درس یا تمرین می‌توانید به هر بازبینی قبلی بازگردید؛ بازگردانی هم نسخه فعلی را اول ثبت می‌کند تا برگشت‌پذیر باشد.
            </p>
            <p className="mt-2 flex items-center gap-2 text-xs">
              <Library className="h-4 w-4" aria-hidden />
              دانسته‌های فعلی یادگیرندگان (پیشرفت، آزمون، ارسال تمرین) هرگز با ویرایش یا بازبینی از بین نمی‌رود؛ فقط محتوای نمایشی عوض می‌شود.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
