import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { TrendChart } from "@/components/admin/trend-chart";
import { requireAdminPermission } from "@/server/authz/session";
import { AdminPermissionError, getAdminReports, type ReportsSnapshot } from "@/server/services/admin-reports";
import { RepositoryUnsupportedError } from "@/server/repositories";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "گزارش‌ها — پنل مدیریت",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Aggregate, PII-free reports: 14-day UTC trends (registrations, enrollments,
 * lesson completions) and the five most-enrolled courses. Numbers come from
 * live COUNT/GROUP BY queries — see src/server/services/admin-reports.ts.
 */
export default async function AdminReportsPage() {
  const actor = await requireAdminPermission("admin:reports:view");

  let report: ReportsSnapshot | null = null;
  let errorMessage: string | null = null;
  try {
    report = await getAdminReports(actor);
  } catch (error) {
    if (error instanceof AdminPermissionError) forbidden();
    if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-reports] failed to build report", error instanceof Error ? error.name : "unknown");
      errorMessage = "ساخت گزارش ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="گزارش‌های تجمیعی"
        description="روند ۱۴ روز اخیر (روزهای تقویم UTC) بر اساس شمارش واقعی رکوردها. هیچ دادهٔ شخصی در این صفحه نمایش داده نمی‌شود و خروجی خالی به‌جای عدد ساختگی، «بدون داده» نشان داده می‌شود."
      />

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}
        </Alert>
      ) : null}

      {report ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <TrendChart title="ثبت‌نام‌های جدید" points={report.users} hint="تعداد حساب‌های ساخته‌شده در هر روز" />
            <TrendChart title="ثبت‌نام در دوره" points={report.enrollments} hint="تعداد enrollmentهای هر روز" />
            <TrendChart title="درس‌های تکمیل‌شده" points={report.completions} hint="بر اساس زمان تکمیل ثبت‌شده روی progress" />
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-bold text-foreground">پربازدیدترین دوره‌ها (بر اساس ثبت‌نام)</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">بر اساس شمارش واقعی ردیف‌های enrollments — شامل دوره‌های پیش‌نویس هم می‌شود چون ثبت‌نام فقط روی دورهٔ منتشرشده ممکن است، عملاً دوره‌ها همه منتشرشده هستند.</p>
            {report.topCourses.length === 0 ? (
              <p className="mt-6 rounded-[1.35rem] border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                هنوز ثبت‌نامی در سیستم ثبت نشده است.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[28rem] text-right text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-2 pe-4 font-semibold">#</th>
                      <th className="py-2 pe-4 font-semibold">دوره</th>
                      <th className="py-2 font-semibold">ثبت‌نام‌ها</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.topCourses.map((course, index) => (
                      <tr key={course.slug} className="border-b border-border/60 last:border-0">
                        <td className="py-2.5 pe-4 tabular-nums text-muted-foreground" dir="ltr">{index + 1}</td>
                        <td className="py-2.5 pe-4">
                          <Link href={`/courses/${course.slug}`} className="font-semibold text-foreground hover:text-primary hover:underline">
                            {course.title}
                          </Link>
                          <span className="ms-2 text-xs text-muted-foreground" dir="ltr">/{course.slug}</span>
                        </td>
                        <td className="py-2.5 font-bold tabular-nums text-foreground" dir="ltr">
                          {course.enrollments.toLocaleString("fa-IR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="text-[11px] text-muted-foreground">
            مبنا: روزهای UTC؛ مجموع‌ها روی همین {report.windowDays.toLocaleString("fa-IR")} روز هستند. برای آمار لحظه‌ای به
            {" "}<Link href="/admin" className="font-semibold text-primary hover:underline">داشبورد</Link>{" "}
            مراجعه کنید. زمان تولید: {new Date(report.generatedAt).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" })}.
          </p>
        </>
      ) : null}
    </div>
  );
}
