import { ButtonLink } from "@/components/ui/button-link";

/** Preserves every active filter in the page links, so paging never drops a search. */
export function UserPagination({
  page,
  totalPages,
  total,
  buildHref,
}: {
  page: number;
  totalPages: number;
  total: number;
  buildHref: (page: number) => string;
}) {
  return (
    <nav aria-label="صفحه‌بندی کاربران" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-sm text-muted-foreground">
        صفحه <span className="font-bold tabular-nums text-foreground">{page.toLocaleString("fa-IR")}</span> از{" "}
        <span className="font-bold tabular-nums text-foreground">{totalPages.toLocaleString("fa-IR")}</span> ·{" "}
        {total.toLocaleString("fa-IR")} کاربر
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <ButtonLink href={buildHref(page - 1)} variant="outline" size="sm" rel="prev">
            صفحه قبل
          </ButtonLink>
        ) : (
          <span aria-disabled="true" className="inline-flex min-h-11 items-center rounded-[1.35rem] border border-border px-3 text-sm text-muted-foreground opacity-50">
            صفحه قبل
          </span>
        )}
        {page < totalPages ? (
          <ButtonLink href={buildHref(page + 1)} variant="outline" size="sm" rel="next">
            صفحه بعد
          </ButtonLink>
        ) : (
          <span aria-disabled="true" className="inline-flex min-h-11 items-center rounded-[1.35rem] border border-border px-3 text-sm text-muted-foreground opacity-50">
            صفحه بعد
          </span>
        )}
      </div>
    </nav>
  );
}
