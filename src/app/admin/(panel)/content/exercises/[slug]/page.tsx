import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { ContentStatusBadge, DIFFICULTY_LABELS } from "@/components/admin/content/content-badges";
import { ExerciseEditorForm } from "@/components/admin/content/exercise-editor-form";
import { RevisionHistory } from "@/components/admin/content/revision-history";
import { setExerciseStatusAction } from "../../actions";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import { getAdminExercise } from "@/server/services/admin-content";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "ویرایش تمرین — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default async function AdminExerciseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Server-side permission check for this page, independent of the layout.
  const actor = await requireAdminPermission("admin:content:view");
  const canManage = can(actor.roles, "admin:content:manage");

  let exercise: Awaited<ReturnType<typeof getAdminExercise>> | null = null;
  let errorMessage: string | null = null;
  try {
    exercise = await getAdminExercise(actor, slug);
  } catch (error) {
    if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-content] exercise detail failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری تمرین ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  if (errorMessage) {
    return (
      <div className="flex flex-col gap-6">
        <PageIntro eyebrow="پنل مدیریت · محتوای آموزشی" title="ویرایش تمرین" description="تمرین‌ها" />
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/content/exercises" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست تمرین‌ها
          </Link>
        </Alert>
      </div>
    );
  }

  if (!exercise) {
    notFound();
  }

  const backHref = `/admin/content/exercises/${exercise.slug}`;

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت · محتوای آموزشی"
        title={exercise.title}
        description={exercise.slug}
        actions={
          <Link href="/admin/content/exercises" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <ArrowRight className="h-4 w-4" aria-hidden />
            بازگشت به فهرست
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <ContentStatusBadge status={exercise.status} />
        <span>{exercise.language}</span>
        <span aria-hidden>·</span>
        <span>{exercise.level === "intermediate" ? "متوسط" : "مقدماتی"}</span>
        <span aria-hidden>·</span>
        <span>{DIFFICULTY_LABELS[exercise.difficulty] ?? exercise.difficulty}</span>
        <span aria-hidden>·</span>
        <span>{exercise.runnerAvailable ? "اجرای مرورگری" : "بدون اجراگر"}</span>
        <span aria-hidden>·</span>
        <span className="tabular-nums">{exercise.revisionCount} بازبینی</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">ویرایش تمرین</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              هر ذخیره، نسخه پیشین را در تاریخچه بازبینی‌ها ثبت می‌کند. کد شروع و گام‌ها با جهت چپ‌به‌راست نمایش داده می‌شوند.
              مالکیت دوره/درس این تمرین از همین صفحه تغییر نمی‌کند.
            </p>
            <div className="mt-4">
              {canManage ? (
                <ExerciseEditorForm exercise={exercise} />
              ) : (
                <p className="text-sm text-muted-foreground">برای ویرایش به مجوز مدیریت محتوا نیاز دارید.</p>
              )}
            </div>
          </Card>

          <RevisionHistory revisions={exercise.revisions} back={backHref} />
        </div>

        <div className="flex flex-col gap-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">وضعیت انتشار</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              {exercise.status === "published"
                ? "این تمرین در فهرست تمرین‌ها و آزمایشگاه دیده می‌شود. لغو انتشار آن را پنهان می‌کند؛ ارسال‌های ثبت‌شده زبان‌آموزان حفظ می‌شود."
                : "این تمرین «پیش‌نویس» است؛ در فهرست عمومی و آزمایشگاه دیده نمی‌شود. پس از کامل شدن محتوا می‌توانید آن را منتشر کنید."}
            </p>
            {canManage ? (
              <div className="mt-4">
                <ConfirmAction
                  action={setExerciseStatusAction}
                  fields={{
                    slug: exercise.slug,
                    operation: exercise.status === "published" ? "unpublish" : "publish",
                  }}
                  triggerLabel={exercise.status === "published" ? "لغو انتشار تمرین" : "انتشار تمرین"}
                  title={exercise.status === "published" ? "لغو انتشار تمرین" : "انتشار تمرین"}
                  description={
                    exercise.status === "published"
                      ? `«${exercise.title}» از فهرست عمومی تمرین‌ها و آزمایشگاه کنار گذاشته می‌شود. ارسال‌های ثبت‌شده زبان‌آموزان حفظ می‌شود.`
                      : `«${exercise.title}» بلافاصله در فهرست عمومی تمرین‌ها و آزمایشگاه نمایش داده می‌شود.`
                  }
                  confirmLabel={exercise.status === "published" ? "لغو انتشار" : "انتشار"}
                  danger={exercise.status === "published"}
                />
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">برای تغییر انتشار به مجوز مدیریت محتوا نیاز دارید.</p>
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">مالکیت تمرین</h2>
            <dl className="mt-3 grid grid-cols-1 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">دوره مالک</dt>
                <dd className="text-foreground" dir="ltr">{exercise.courseSlug}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">درس</dt>
                <dd className="text-foreground" dir="ltr">{exercise.lessonSlug ?? "— (تمرین مستقل)"}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              مالکیت تمرین (دوره و درس) برای حفظ یکپارچگی لینک‌های عمومی تغییر نمی‌کند؛ برای جابه‌جایی، تمرین جدید بسازید و این یکی را لغو انتشار کنید.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
