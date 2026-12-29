import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { MoveCourseButton } from "@/components/admin/courses/move-course-button";
import {
  CourseStatusBadge,
  formatCourseDate,
  languageLabel,
  levelLabel,
} from "@/components/admin/courses/course-badges";
import { setCoursePublishedAction } from "../actions";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import { getAdminCourse } from "@/server/services/admin-courses";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "جزئیات دوره — پنل مدیریت",
  robots: { index: false, follow: false },
};

const HEALTH_ICON = {
  error: ShieldAlert,
  warning: TriangleAlert,
  info: Info,
} as const;

const HEALTH_TONE = {
  error: "text-error",
  warning: "text-warning",
  info: "text-info",
} as const;

export default async function AdminCourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Server-side permission check for this page, independent of the layout.
  const actor = await requireAdminPermission("admin:courses:view");
  const canManage = can(actor.roles, "admin:courses:manage");

  let result: Awaited<ReturnType<typeof getAdminCourse>> | null = null;
  let errorMessage: string | null = null;
  try {
    result = await getAdminCourse(actor, slug);
  } catch (error) {
    if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-courses] detail failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری جزئیات دوره ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  if (errorMessage) {
    return (
      <div className="flex flex-col gap-6">
        <PageIntro eyebrow="پنل مدیریت" title="جزئیات دوره" description="دوره‌ها" />
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/courses" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست دوره‌ها
          </Link>
        </Alert>
      </div>
    );
  }

  if (!result) {
    notFound();
  }

  const { course, health } = result;
  const totalLessons = course.lessonCountActual;
  const passRate = course.quizAttempts > 0 ? Math.round((course.passedQuizAttempts / course.quizAttempts) * 100) : null;

  const stats: Array<{ label: string; value: string }> = [
    { label: "ثبت‌نام‌ها", value: course.enrollmentCount.toLocaleString("fa-IR") },
    { label: "یادگیرندگان فعال", value: course.activeLearners.toLocaleString("fa-IR") },
    { label: "درس‌های کامل‌شده", value: course.completedLessons.toLocaleString("fa-IR") },
    { label: "درس‌های در جریان", value: course.inProgressLessons.toLocaleString("fa-IR") },
    { label: "تلاش‌های آزمون", value: course.quizAttempts.toLocaleString("fa-IR") },
    { label: "نرخ قبولی آزمون", value: passRate === null ? "—" : `${passRate.toLocaleString("fa-IR")}٪` },
    { label: "تمرین‌های حل‌شده (ردیف)", value: course.submissions.toLocaleString("fa-IR") },
    { label: "تمرین‌های موجود", value: course.exerciseCount.toLocaleString("fa-IR") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت · دوره‌ها"
        title={course.title}
        description={course.description}
        actions={
          <Link href="/admin/courses" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <ArrowRight className="h-4 w-4" aria-hidden />
            بازگشت به فهرست
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <CourseStatusBadge published={course.published} />
        <span>{languageLabel(course.language)}</span>
        <span aria-hidden>·</span>
        <span>{levelLabel(course.level)}</span>
        <span aria-hidden>·</span>
        <span dir="ltr">{course.slug}</span>
        <span aria-hidden>·</span>
        <span>ثبت {formatCourseDate(course.createdAt)}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">آمار واقعی دوره</h2>
            <p className="mt-1 text-xs text-muted-foreground">همه اعداد از کوئری‌های مستقیم پایگاه داده می‌آیند؛ هیچ برآوردی وجود ندارد.</p>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {stats.map((item) => (
                <div key={item.label} className="rounded-[1.35rem] border border-border bg-surface p-3">
                  <dt className="text-[11px] leading-5 text-muted-foreground">{item.label}</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums text-foreground">{item.value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">سلامت محتوا و پیکربندی</h2>
            {health.length === 0 ? (
              <p className="mt-3 text-sm text-success">هیچ مشکلی یافت نشد؛ دوره آماده انتشار است.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {health.map((finding, index) => {
                  const Icon = HEALTH_ICON[finding.severity];
                  return (
                    <li key={`${finding.kind}-${index}`} className="flex items-start gap-2 text-sm leading-7">
                      <Icon className={`mt-1 h-4 w-4 shrink-0 ${HEALTH_TONE[finding.severity]}`} aria-hidden />
                      <span className="text-foreground">{finding.message}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">اطلاعات ساختاری</h2>
            <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">تعداد درس (ذخیره‌شده / واقعی)</dt>
                <dd className="tabular-nums text-foreground">{course.lessonCount} / {course.lessonCountActual}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">مدت تقریبی</dt>
                <dd className="tabular-nums text-foreground">{course.durationMinutes} دقیقه</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">دسترسی اجراگر کد</dt>
                <dd className="text-foreground">{course.runnerAvailability === "browser" ? "اجرای مرورگر" : "فقط نمایش"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">ترتیب نمایش</dt>
                <dd className="tabular-nums text-foreground">{course.order}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">پیش‌نیازها</dt>
                <dd className="text-foreground" dir="ltr">
                  {course.prerequisiteCourseSlugs.length > 0 ? course.prerequisiteCourseSlugs.join("، ") : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">دوره بعدی</dt>
                <dd className="text-foreground" dir="ltr">{course.nextCourseSlug ?? "—"}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-6 text-muted-foreground">
              عنوان، توضیح، سطح، زبان، مدت و ساختار محتوایی دوره از فایل‌های محتوای مخزن می‌آیند و با هر بازنشر همگام می‌شوند؛
              وضعیت انتشار و ترتیب نمایش در همین پنل مدیریت می‌شوند و بازنشر آن‌ها را پاک نمی‌کند.
              {totalLessons === 0 ? " این دوره هنوز درسی ندارد." : null}
            </p>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">وضعیت انتشار</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              {course.published
                ? "این دوره در کاتالوگ عمومی، صفحه دوره و درس‌های آن دیده می‌شود. لغو انتشار آن را از دسترسی عمومی خارج می‌کند (پیشرفت کاربران ثبت‌شده از بین نمی‌رود)."
                : "این دوره «پیش‌نویس» است؛ در کاتالوگ عمومی و درس‌ها دیده نمی‌شود. پس از کامل شدن محتوا می‌توانید آن را منتشر کنید."}
            </p>
            {canManage ? (
              <div className="mt-4">
                <ConfirmAction
                  action={setCoursePublishedAction}
                  fields={{ slug: course.slug, operation: course.published ? "unpublish" : "publish" }}
                  triggerLabel={course.published ? "لغو انتشار دوره" : "انتشار دوره"}
                  title={course.published ? "لغو انتشار دوره" : "انتشار دوره"}
                  description={
                    course.published
                      ? `«${course.title}» از کاتالوگ عمومی حذف می‌شود؛ صفحات دوره و درس‌های آن برای همه در دسترس نخواهد بود. پیشرفت ثبت‌شده زبان‌آموزان حفظ می‌شود و انتشار دوباره همیشه ممکن است.`
                      : `«${course.title}» بلافاصله در کاتالوگ عمومی نمایش داده می‌شود و صفحات دوره و درس‌ها در دسترس خواهند بود.`
                  }
                  confirmLabel={course.published ? "لغو انتشار" : "انتشار"}
                  danger={course.published}
                />
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">برای تغییر انتشار به مجوز مدیریت دوره نیاز دارید.</p>
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">ترتیب نمایش</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              جایگاه فعلی: <span className="font-bold tabular-nums text-foreground">{course.order}</span>. جابجایی با همسایه‌ی مجاور
              در یک تراکنش انجام و ثبت می‌شود.
            </p>
            {canManage ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <MoveCourseButton slug={course.slug} direction="up" label="بالاتر ↑" />
                <MoveCourseButton slug={course.slug} direction="down" label="پایین‌تر ↓" />
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">برای تغییر ترتیب به مجوز مدیریت دوره نیاز دارید.</p>
            )}
          </Card>

          <Card className="border-warning/40 p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-foreground">حذف دوره</h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              حذف دوره عمداً در این نسخه پیاده‌سازی نشده است: حذف دوره یعنی حذف یا بی‌صاحب‌شدن صدها ردیف پیشرفت، ارسال، آزمون و یادداشت؛
              این عملیات به یک طراحی بازبینی‌شده و جداگانه نیاز دارد و «لغو انتشار» جایگزین امن آن است.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
