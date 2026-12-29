import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { AdminCard, AdminStatCard, AdminStatRow } from "@/components/admin/admin-stat-card";
import { ButtonLink } from "@/components/ui/button-link";
import { can, type AdminPermission } from "@/server/authz/permissions";
import { getAdminAccess } from "@/server/authz/session";
import { getRepositories, type AdminOverviewStats } from "@/server/repositories";

export const metadata: Metadata = {
  title: "داشبورد مدیریت — کدنوا",
  robots: { index: false, follow: false },
};

/**
 * Real dashboard statistics. Every number is a COUNT over the live database,
 * computed in the repository layer (src/server/repositories/postgres.ts) —
 * the page never invents, estimates, or caches fake figures.
 */
export default async function AdminDashboardPage() {
  // Layout already authorized; re-check here so the page is safe standalone
  // (e.g. if mounted under a different segment) and so the data fetch and the
  // authorization cannot diverge.
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    // Guests are handled by the layout; this branch is a defensive guard.
    return (
      <Alert variant="error" role="alert">
        دسترسی غیرمجاز — این صفحه فقط برای مدیران است.
      </Alert>
    );
  }
  if (!can(access.roles, "admin:stats:view")) {
    // Staff without aggregate-stats access land on the first module they CAN
    // use instead of a 403 wall. Pages still enforce their own permissions.
    const priorities: Array<[AdminPermission, string]> = [
      ["admin:courses:view", "/admin/courses"],
      ["admin:content:view", "/admin/content"],
      ["admin:blog:view", "/admin/blog"],
      ["admin:users:view", "/admin/users"],
      ["admin:reports:view", "/admin/reports"],
      ["admin:security:view", "/admin/security"],
      ["admin:settings:view", "/admin/settings"],
    ];
    const first = priorities.find(([permission]) => can(access.roles, permission));
    redirect(first ? first[1] : "/");
  }

  let stats: AdminOverviewStats;
  try {
    stats = await getRepositories().admin.getOverviewStats();
  } catch (error) {
    // Never render a half-empty dashboard with zeros: a failure is shown as
    // an explicit error state so it is not mistaken for "no data".
    console.error("[admin] failed to load overview stats", error);
    return (
      <Card className="p-6">
        <h1 className="text-xl font-extrabold text-foreground">داشبورد مدیریت</h1>
        <Alert variant="error" className="mt-4" role="alert">
          آمار داشبورد در دسترس نیست. اتصال دیتابیس برقرار نیست یا کوئری ناموفق بود؛ صفحه خالی
          نمایش داده نمی‌شود تا با «داده‌ای وجود ندارد» اشتباه گرفته نشود.
        </Alert>
      </Card>
    );
  }

  const passRate = stats.quizAttempts > 0 ? Math.round((stats.passedQuizAttempts / stats.quizAttempts) * 100) : 0;
  const completionRate =
    stats.completedLessons + stats.inProgressLessons > 0
      ? Math.round((stats.completedLessons / (stats.completedLessons + stats.inProgressLessons)) * 100)
      : 0;

  // Quick module links filtered by the same server-side permissions the
  // target pages enforce — staff without a permission never see a dead link.
  const quickModules: Array<[AdminPermission, string, string]> = [
    ["admin:users:view", "/admin/users", "مدیریت کاربران"],
    ["admin:courses:view", "/admin/courses", "مدیریت دوره‌ها"],
    ["admin:content:view", "/admin/content", "استودیوی محتوا"],
    ["admin:blog:view", "/admin/blog", "نظارت Nova Blog"],
    ["admin:reports:view", "/admin/reports", "گزارش‌های پلتفرم"],
    ["admin:security:view", "/admin/security", "رویدادهای امنیتی"],
    ["admin:settings:view", "/admin/settings", "تنظیمات سایت"],
  ];
  const visibleQuickModules = quickModules.filter(([permission]) => can(access.roles, permission));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-foreground">داشبورد مدیریت</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          نمای کلی زنده از دیتابیس — همه اعداد شمارش واقعی روی داده‌های فعلی هستند.
        </p>
      </div>

      <section aria-labelledby="admin-overview" className="space-y-3">
        <h2 id="admin-overview" className="text-sm font-bold text-foreground">
          نمای کلی
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <AdminStatCard label="کاربران" value={stats.users} hint={`کاربر جدید در ۷ روز: ${stats.newUsers7d.toLocaleString("fa-IR")}`} />
          <AdminStatCard label="مدیران" value={stats.admins} />
          <AdminStatCard label="مربی‌ها" value={stats.mentors} />
          <AdminStatCard label="زبان‌آموزان فعال" value={stats.activeLearners} hint="با حداقل یک درس تکمیل‌شده یا در جریان" />
        </div>
      </section>

      <section aria-labelledby="admin-content" className="space-y-3">
        <h2 id="admin-content" className="text-sm font-bold text-foreground">
          محتوا
        </h2>
        <AdminCard title="دوره‌ها و درس‌ها" description="شمارش واقعی رکوردهای موجود در دیتابیس.">
          <ul>
            <AdminStatRow label="دوره‌ها" value={stats.courses} hint={`${stats.publishedCourses.toLocaleString("fa-IR")} منتشرشده`} />
            <AdminStatRow label="درس‌ها" value={stats.lessons} />
            <AdminStatRow label="تمرین‌ها" value={stats.exercises} />
            <AdminStatRow label="ثبت‌نام‌ها" value={stats.enrollments} />
          </ul>
        </AdminCard>
      </section>

      <section aria-labelledby="admin-engagement" className="space-y-3">
        <h2 id="admin-engagement" className="text-sm font-bold text-foreground">
          تعامل و ارزیابی
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <AdminCard title="پیشرفت درس‌ها">
            <ul>
              <AdminStatRow label="درس‌های تکمیل‌شده" value={stats.completedLessons} hint={`نرخ تکمیل: ${completionRate.toLocaleString("fa-IR")}٪`} />
              <AdminStatRow label="درس‌های در جریان" value={stats.inProgressLessons} />
              <AdminStatRow label="یادداشت‌ها" value={stats.notes} />
              <AdminStatRow label="نشان‌های درس" value={stats.bookmarks} />
            </ul>
          </AdminCard>
          <AdminCard title="آزمون‌ها و تمرین‌ها">
            <ul>
              <AdminStatRow label="تلاش‌های آزمون" value={stats.quizAttempts} />
              <AdminStatRow label="تلاش‌های موفق" value={stats.passedQuizAttempts} hint={`نرخ موفقیت: ${passRate.toLocaleString("fa-IR")}٪`} />
              <AdminStatRow label="راه‌حل‌های ارسالی" value={stats.submissions} />
              <AdminStatRow label="تاریخچه ارسال‌ها" value={stats.submissionHistory} />
            </ul>
          </AdminCard>
        </div>
      </section>

      {visibleQuickModules.length > 0 ? (
        <AdminCard title="دسترسی سریع به ماژول‌ها" description="فقط ماژول‌هایی که مجوزشان را داری نمایش داده می‌شوند؛ Nova Blog (مقالات تحریریه و نوشته‌های جامعه) از همین‌جا نظارت می‌شود.">
          <div className="flex flex-wrap gap-2">
            {visibleQuickModules.map(([, href, label]) => (
              <ButtonLink key={href} href={href} size="sm" variant="outline">
                {label}
              </ButtonLink>
            ))}
          </div>
        </AdminCard>
      ) : null}
    </div>
  );
}
