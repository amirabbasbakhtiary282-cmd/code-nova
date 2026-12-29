import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { PageIntro } from "@/components/layout/page-intro";
import { LessonFilters, type LessonFilterValues } from "@/components/admin/content/lesson-filters";
import { ExerciseTable } from "@/components/admin/content/exercise-table";
import { CreateExerciseForm } from "@/components/admin/content/create-content-forms";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import {
  AdminContentInputError,
  listAdminCourseOptions,
  listAdminExercises,
  type AdminExerciseListPage,
} from "@/server/services/admin-content";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const metadata = {
  title: "تمرین‌ها — پنل مدیریت",
  robots: { index: false, follow: false },
};

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

/** Filters are URL state; every page link preserves them. */
function hrefFor(filters: LessonFilterValues, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.course) params.set("course", filters.course);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/content/exercises?${query}` : "/admin/content/exercises";
}

export default async function AdminExercisesPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const actor = await requireAdminPermission("admin:content:view");

  const filters: LessonFilterValues = {
    q: firstValue(params.q).trim().slice(0, 100),
    status: firstValue(params.status).trim(),
    course: firstValue(params.course).trim(),
  };

  let list: AdminExerciseListPage | null = null;
  let errorMessage: string | null = null;
  try {
    list = await listAdminExercises(actor, params);
  } catch (error) {
    if (error instanceof AdminContentInputError || error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-content] exercise list failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری فهرست تمرین‌ها ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  let courseOptions: Array<{ slug: string; title: string }> = [];
  try {
    courseOptions = await listAdminCourseOptions(actor);
  } catch {
    courseOptions = [];
  }

  const canManage = can(actor.roles, "admin:content:manage");

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت · محتوای آموزشی"
        title="مدیریت تمرین‌ها"
        description="صورت مسئله، کد شروع، گام‌های حل و راهنما را با اعتبارسنجی سروری ویرایش کنید. انتشار پس از چرخه پیش‌نویس ← بازبینی ← تأیید در فهرست تمرین‌ها و آزمایشگاه اعمال می‌شود."
      />

      <Card className="p-4 sm:p-5">
        <LessonFilters values={filters} courses={courseOptions} basePath="/admin/content/exercises" itemLabel="تمرین" />
      </Card>

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/content/exercises" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست کامل
          </Link>
        </Alert>
      ) : null}

      {list && list.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-bold text-foreground">تمرینی با این فیلترها پیدا نشد.</p>
          <p className="text-sm text-muted-foreground">عبارت جست‌وجو، دوره یا وضعیت را تغییر دهید.</p>
          <ButtonLink href="/admin/content/exercises" variant="outline" size="sm">
            نمایش همه تمرین‌ها
          </ButtonLink>
        </Card>
      ) : null}

      {list && list.items.length > 0 ? (
        <>
          <ExerciseTable exercises={list.items} />
          <AdminPagination
            page={list.page}
            totalPages={list.totalPages}
            total={list.total}
            buildHref={(page) => hrefFor(filters, page)}
            itemLabel="تمرین"
            ariaLabel="صفحه‌بندی تمرین‌ها"
          />
        </>
      ) : null}

      {canManage ? (
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-extrabold text-foreground">ساخت تمرین پیش‌نویس</h2>
          <p className="mt-1 text-sm leading-7 text-muted-foreground">
            تمرین جدید با اسکلت اولیه به‌صورت «پیش‌نویس» ساخته می‌شود و در فهرست عمومی دیده نمی‌شود تا کامل و منتشر شود.
            به‌صورت مستقل از درس‌ها ذخیره می‌شود؛ تمرین‌های درس‌ها را از طریق ویرایش درس می‌توانید ببینید.
          </p>
          <div className="mt-4">
            <CreateExerciseForm courses={courseOptions} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
