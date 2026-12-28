import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { PageIntro } from "@/components/layout/page-intro";
import { UserFilters, type UserFilterValues } from "@/components/admin/users/user-filters";
import { UserPagination } from "@/components/admin/users/user-pagination";
import { UserTable } from "@/components/admin/users/user-table";
import { requireAdminPermission } from "@/server/authz/session";
import { AdminInputError, listAdminUsers, type AdminUserListPage } from "@/server/services/admin-users";
import { RepositoryUnsupportedError } from "@/server/repositories";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

/** Builds a list URL that keeps the active filters and changes only the page. */
function hrefFor(filters: UserFilterValues, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.role) params.set("role", filters.role);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/users?${query}` : "/admin/users";
}

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  // Server-side permission check for this page, independent of the layout.
  const actor = await requireAdminPermission("admin:users:view");

  const filters: UserFilterValues = {
    q: firstValue(params.q).trim().slice(0, 100),
    role: firstValue(params.role).trim(),
    from: firstValue(params.from).trim(),
    to: firstValue(params.to).trim(),
    sort: firstValue(params.sort).trim(),
    status: firstValue(params.status).trim(),
  };

  let list: AdminUserListPage | null = null;
  let errorMessage: string | null = null;
  try {
    list = await listAdminUsers(actor, params);
  } catch (error) {
    if (error instanceof AdminInputError) {
      errorMessage = error.message;
    } else if (error instanceof RepositoryUnsupportedError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-users] list failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری فهرست کاربران ممکن نشد. دوباره تلاش کنید؛ داده‌ای تغییر نکرده است.";
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="مدیریت کاربران"
        description="جست‌وجو، فیلتر و مدیریت نقش‌ها. هر تغییر نقش، تأیید می‌خواهد و در گزارش عملیات ثبت می‌شود."
      />

      <Card className="p-4 sm:p-5">
        <UserFilters values={filters} />
      </Card>

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}{" "}
          <Link href="/admin/users" className="font-semibold underline underline-offset-4">
            بازگشت به فهرست کامل
          </Link>
        </Alert>
      ) : null}

      {list && list.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-bold text-foreground">کاربری با این فیلترها پیدا نشد.</p>
          <p className="text-sm text-muted-foreground">عبارت جست‌وجو یا بازه تاریخ را تغییر دهید.</p>
          <ButtonLink href="/admin/users" variant="outline" size="sm">
            نمایش همه کاربران
          </ButtonLink>
        </Card>
      ) : null}

      {list && list.items.length > 0 ? (
        <>
          <UserTable users={list.items} />
          <UserPagination
            page={list.page}
            totalPages={list.totalPages}
            total={list.total}
            buildHref={(page) => hrefFor(filters, page)}
          />
        </>
      ) : null}
    </div>
  );
}
