import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { PageIntro } from "@/components/layout/page-intro";
import { CourseFilters, type CourseFilterValues } from "@/components/admin/courses/course-filters";
import { CourseTable } from "@/components/admin/courses/course-table";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { CreateCourseForm } from "@/components/admin/courses/create-course-form";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import {
  AdminCourseInputError,
  listAdminCourses,
  type AdminCourseListPage,
} from "@/server/services/admin-courses";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "دوره‌ها — پنل مدیریت",
  robots: { index: false, follow: false },
};

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

/** Filters are URL state; every page link preserves them. */
function hrefFor(filters: CourseFilterValues, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.sort && filters.sort !== "order") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/courses?${query}` : "/admin/courses";
}

export default async function AdminCoursesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  // Server-side permission check for this page, independent of the layout.
  const actor = await requireAdminPermission("admin:courses:view");

  const filters: CourseFilterValues = {
    q: firstValue(params.q).trim().slice(0, 100),
    status: firstValue(params.status).trim(),
    sort: firstValue(params.sort).trim(),
  };

  let list: AdminCourseListPage | null = null;
  let errorMessage: string | null = null;
  try {
    list = await listAdminCourses(actor, params);
  } catch (error) {
    if (error instanceof AdminCourseInputError || error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-courses] list failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری فهرست دوره‌ها ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  const canManage = can(actor.roles, "admin:courses:manage");

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="مدیریت دوره‌ها"
        description="وضعیت انتشار، ترتیب نمایش و سلامت دوره‌ها. تغییرات انتشار فوراً روی کاتالوگ عمومی اعمال می‌شود و در گزارش عملیات ثبت می‌گردد."
      />

      <Card className="p-4 sm:p-5">
        <CourseFilters values={filters} />
      </Card>

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/courses" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست کامل
          </Link>
        </Alert>
      ) : null}

      {list && list.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-bold text-foreground">دوره‌ای با این فیلترها پیدا نشد.</p>
          <p className="text-sm text-muted-foreground">عبارت جست‌وجو یا وضعیت انتشار را تغییر دهید.</p>
          <ButtonLink href="/admin/courses" variant="outline" size="sm">
            نمایش همه دوره‌ها
          </ButtonLink>
        </Card>
      ) : null}

      {list && list.items.length > 0 ? (
        <>
          <CourseTable courses={list.items} />
          <AdminPagination
            page={list.page}
            totalPages={list.totalPages}
            total={list.total}
            buildHref={(page) => hrefFor(filters, page)}
            itemLabel="دوره"
            ariaLabel="صفحه‌بندی دوره‌ها"
          />
        </>
      ) : null}

      {canManage ? (
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-extrabold text-foreground">ساخت دوره پیش‌نویس</h2>
          <p className="mt-1 text-sm leading-7 text-muted-foreground">
            دوره جدید به‌صورت «پیش‌نویس» ساخته می‌شود: در کاتالوگ عمومی و صفحه درس‌ها دیده نمی‌شود.
            پس از افزودن درس‌ها و کامل شدن، می‌توانید آن را از صفحه جزئیات منتشر کنید.
          </p>
          <div className="mt-4">
            <CreateCourseForm />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
