import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { PageIntro } from "@/components/layout/page-intro";
import { requireAdminPermission } from "@/server/authz/session";
import { AdminInputError, AdminPermissionError, listAuditEvents, SECURITY_PAGE_SIZE } from "@/server/services/admin-security";
import type { AuditLogPage } from "@/server/repositories/types";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "امنیت — پنل مدیریت",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

function pageHref(actionPrefix: string, page: number): string {
  const params = new URLSearchParams();
  if (actionPrefix) params.set("action", actionPrefix);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/security?${query}` : "/admin/security";
}

function formatMeta(meta: Record<string, unknown> | null): string | null {
  if (!meta) return null;
  let text: string;
  try {
    text = JSON.stringify(meta);
  } catch {
    return null;
  }
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

/**
 * Read-only window into the audit_logs table (newest first). Access is
 * restricted to admin:security:view (admin / super_admin) — regular staff
 * never see administrative history. Sessions are stateless JWTs: individual
 * sessions cannot be listed or revoked from here; disabling an account takes
 * effect on its very next request (see src/server/authz/account.ts).
 */
export default async function AdminSecurityPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const actor = await requireAdminPermission("admin:security:view");
  const actionPrefix = firstValue(params.action).trim().toLowerCase();

  let page: AuditLogPage | null = null;
  let errorMessage: string | null = null;
  try {
    page = await listAuditEvents(actor, params);
  } catch (error) {
    if (error instanceof AdminPermissionError) forbidden();
    if (error instanceof AdminInputError) {
      errorMessage = error.message;
    } else {
      console.error("[admin-security] audit list failed", error instanceof Error ? error.name : "unknown");
      errorMessage = "بارگذاری گزارش عملیات ممکن نشد. دوباره تلاش کنید.";
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="امنیت و گزارش عملیات"
        description="این صفحه فقط خواندنی است. عملیات حساس پنل در audit_logs ثبت می‌شود و اینجا با فیلتر و صفحه‌بندی نمایش داده می‌شود. نشست‌ها stateless JWT هستند و تک‌تک قابل ابطال نیستند؛ غیرفعال‌سازی حساب از صفحه کاربران آنی اثر می‌کند."
      />

      <Card className="p-4 sm:p-5">
        <form method="get" className="flex flex-wrap items-end gap-3" role="search">
          <div className="flex min-w-56 flex-1 flex-col gap-2">
            <label htmlFor="action" className="text-sm font-semibold text-foreground">
              فیلتر رویداد (پیشوند action)
            </label>
            <input
              id="action"
              name="action"
              type="text"
              defaultValue={actionPrefix}
              dir="ltr"
              placeholder="admin.users / admin.settings / user.register"
              pattern="[a-z0-9._-]{1,64}"
              autoComplete="off"
              className="field"
            />
            <p className="text-[11px] text-muted-foreground">فقط حروف کوچک لاتین، عدد، نقطه، خط تیره و زیرخط؛ برای دیدن همه، خالی بگذارید.</p>
          </div>
          <button type="submit" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:border-primary/40 hover:text-primary">
            اعمال فیلتر
          </button>
          {actionPrefix ? (
            <ButtonLink href="/admin/security" variant="ghost" size="sm">
              پاک‌کردن فیلتر
            </ButtonLink>
          ) : null}
        </form>
      </Card>

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}
        </Alert>
      ) : null}

      {page && page.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-bold text-foreground">رویدادی با این فیلتر ثبت نشده است.</p>
          <p className="text-sm text-muted-foreground">پیشوند را تغییر دهید یا فیلتر را پاک کنید.</p>
        </Card>
      ) : null}

      {page && page.items.length > 0 ? (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[44rem] text-right text-sm">
              <thead className="bg-surface">
                <tr className="text-xs text-muted-foreground">
                  <th className="p-3 font-semibold">زمان</th>
                  <th className="p-3 font-semibold">رویداد</th>
                  <th className="p-3 font-semibold">کاربر</th>
                  <th className="p-3 font-semibold">جزئیات</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((item) => {
                  const meta = formatMeta(item.meta);
                  return (
                    <tr key={item.id} className="border-t border-border/60 align-top">
                      <td className="p-3 whitespace-nowrap text-muted-foreground">
                        {item.createdAt.toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "medium" })}
                      </td>
                      <td className="p-3">
                        <code dir="ltr" className="rounded-md bg-surface px-1.5 py-0.5 text-xs">{item.action}</code>
                      </td>
                      <td className="p-3">
                        {item.actorId === null ? (
                          <span className="text-xs text-muted-foreground">سیستم</span>
                        ) : (
                          <span>
                            {item.actorName ?? "کاربر حذف‌شده"}
                            <span className="ms-1.5 text-xs text-muted-foreground" dir="ltr">#{item.actorId}</span>
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {meta ? (
                          <code dir="ltr" title={meta} className="block max-w-xs truncate text-[11px] text-muted-foreground">
                            {meta}
                          </code>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <nav aria-label="صفحه‌بندی رویدادها" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-muted-foreground">
              صفحه <span className="font-bold tabular-nums text-foreground">{page.page.toLocaleString("fa-IR")}</span> از{" "}
              <span className="font-bold tabular-nums text-foreground">{page.totalPages.toLocaleString("fa-IR")}</span> ·{" "}
              {page.total.toLocaleString("fa-IR")} رویداد
            </p>
            <div className="flex gap-2">
              {page.page > 1 ? (
                <ButtonLink href={pageHref(actionPrefix, page.page - 1)} variant="outline" size="sm" rel="prev">
                  صفحه قبل
                </ButtonLink>
              ) : null}
              {page.page < page.totalPages ? (
                <ButtonLink href={pageHref(actionPrefix, page.page + 1)} variant="outline" size="sm" rel="next">
                  صفحه بعد
                </ButtonLink>
              ) : null}
            </div>
          </nav>
        </>
      ) : null}
    </div>
  );
}
