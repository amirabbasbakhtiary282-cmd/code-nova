import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileCode2, ListChecks } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { ContentStatusBadge } from "@/components/admin/content/content-badges";
import { LessonEditorForm } from "@/components/admin/content/lesson-editor-form";
import { RevisionHistory } from "@/components/admin/content/revision-history";
import { setLessonStatusAction } from "../../../actions";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import { getAdminLesson } from "@/server/services/admin-content";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "ویرایش درس — پنل مدیریت",
  robots: { index: false, follow: false },
};

function embeddedTitles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const titles: string[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === "object" && typeof (entry as { title?: unknown }).title === "string") {
      titles.push((entry as { title: string }).title);
    }
  }
  return titles;
}

export default async function AdminLessonDetailPage({ params }: { params: Promise<{ courseSlug: string; lessonSlug: string }> }) {
  const { courseSlug, lessonSlug } = await params;
  // Server-side permission check for this page, independent of the layout.
  const actor = await requireAdminPermission("admin:content:view");
  const canManage = can(actor.roles, "admin:content:manage");

  let lesson: Awaited<ReturnType<typeof getAdminLesson>> | null = null;
  let errorMessage: string | null = null;
  try {
    lesson = await getAdminLesson(actor, courseSlug, lessonSlug);
  } catch (error) {
    if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-content] lesson detail failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری درس ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  if (errorMessage) {
    return (
      <div className="flex flex-col gap-6">
        <PageIntro eyebrow="پنل مدیریت · محتوای آموزشی" title="ویرایش درس" description="درس‌ها" />
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/content/lessons" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست درس‌ها
          </Link>
        </Alert>
      </div>
    );
  }

  if (!lesson) {
    notFound();
  }

  const embedded = embeddedTitles(lesson.embeddedExercises);
  const backHref = `/admin/content/lessons/${lesson.courseSlug}/${lesson.slug}`;

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت · محتوای آموزشی"
        title={lesson.title}
        description={`${lesson.courseSlug} / ${lesson.slug}`}
        actions={
          <Link href="/admin/content/lessons" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <ArrowRight className="h-4 w-4" aria-hidden />
            بازگشت به فهرست
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <ContentStatusBadge status={lesson.status} />
        <span className="tabular-nums">ترتیب {lesson.orderIndex}</span>
        <span aria-hidden>·</span>
        <span className="tabular-nums">{lesson.durationMinutes} دقیقه</span>
        <span aria-hidden>·</span>
        <span className="tabular-nums">{lesson.revisionCount} بازبینی</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">ویرایش درس</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              هر ذخیره، نسخه پیشین را در تاریخچه بازبینی‌ها ثبت می‌کند. متون مارک‌داون و کد با جهت چپ‌به‌راست نمایش داده می‌شوند.
            </p>
            <div className="mt-4">
              {canManage ? (
                <LessonEditorForm lesson={lesson} />
              ) : (
                <p className="text-sm text-muted-foreground">برای ویرایش به مجوز مدیریت محتوا نیاز دارید.</p>
              )}
            </div>
          </Card>

          <RevisionHistory
            revisions={lesson.revisions}
            back={backHref}
          />
        </div>

        <div className="flex flex-col gap-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">وضعیت انتشار</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              {lesson.status === "published"
                ? "این درس در مسیر یادگیری عمومی دیده می‌شود. لغو انتشار آن را پنهان می‌کند؛ پیشرفت ثبت‌شده زبان‌آموزان حفظ می‌شود."
                : "این درس «پیش‌نویس» است؛ در سایت عمومی دیده نمی‌شود. پس از کامل شدن محتوا می‌توانید آن را منتشر کنید."}
            </p>
            {canManage ? (
              <div className="mt-4">
                <ConfirmAction
                  action={setLessonStatusAction}
                  fields={{
                    courseSlug: lesson.courseSlug,
                    lessonSlug: lesson.slug,
                    operation: lesson.status === "published" ? "unpublish" : "publish",
                  }}
                  triggerLabel={lesson.status === "published" ? "لغو انتشار درس" : "انتشار درس"}
                  title={lesson.status === "published" ? "لغو انتشار درس" : "انتشار درس"}
                  description={
                    lesson.status === "published"
                      ? `«${lesson.title}» از مسیر یادگیری عمومی کنار گذاشته می‌شود؛ صفحه درس برای همه در دسترس نخواهد بود. پیشرفت ثبت‌شده زبان‌آموزان حفظ می‌شود.`
                      : `«${lesson.title}» بلافاصله در مسیر یادگیری عمومی نمایش داده می‌شود و صفحه درس در دسترس خواهد بود.`
                  }
                  confirmLabel={lesson.status === "published" ? "لغو انتشار" : "انتشار"}
                  danger={lesson.status === "published"}
                />
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">برای تغییر انتشار به مجوز مدیریت محتوا نیاز دارید.</p>
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">تمرین‌های جاسازی‌شده در درس</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              این تمرین‌ها بخشی از متن درس‌اند و در خود ردیف درس ذخیره می‌شوند؛ فقط از همین فرم (بخش مثال‌ها و متن) قابل ویرایش‌اند و حالت انتشار جداگانه ندارند.
            </p>
            {embedded.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-1.5 text-sm text-foreground">
                {embedded.slice(0, 8).map((title, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <FileCode2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">{title}</span>
                  </li>
                ))}
                {embedded.length > 8 ? (
                  <li className="text-xs text-muted-foreground">+{embedded.length - 8} تمرین دیگر…</li>
                ) : null}
              </ul>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                <ListChecks className="h-4 w-4" aria-hidden />
                این درس تمرین جاسازی‌شده ندارد.
              </p>
            )}
            <Link href="/admin/content/exercises" className="mt-4 inline-block text-xs font-semibold text-primary hover:underline">
              مدیریت تمرین‌های مستقل ←
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
