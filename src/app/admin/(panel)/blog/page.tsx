import type { Metadata } from "next";
import Link from "next/link";
import { FileWarning, Newspaper, ScrollText, ShieldAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";
import { AdminCard, AdminStatCard } from "@/components/admin/admin-stat-card";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { PageIntro } from "@/components/layout/page-intro";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import { getAdminBlogData, listAdminPosts } from "@/server/services/blog";
import { hidePostAction, publishPostAction, rejectPostAction, resolveReportAction } from "./actions";
import type { BlogPostStatus, BlogReportReason } from "@/server/repositories";

export const metadata: Metadata = {
  title: "مدیریت وبلاگ نووا — پنل مدیریت",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const statusBadge: Record<BlogPostStatus, { label: string; variant: "neutral" | "warning" | "success" | "error" }> = {
  draft: { label: "پیش‌نویس", variant: "neutral" },
  pending_review: { label: "منتظر بازبینی", variant: "warning" },
  published: { label: "منتشرشده", variant: "success" },
  hidden: { label: "مخفی", variant: "error" },
};

const reasonLabel: Record<BlogReportReason, string> = {
  spam: "هرزنامه / تبلیغات",
  abuse: "توهین یا آزار",
  misinformation: "اطلاعات نادرست",
  copyright: "نقض حق تکثیر",
  appeal: "اعتراض به تصمیم نظارتی",
  other: "سایر",
};

function formatDate(date: Date | null): string | null {
  if (!date) return null;
  return new Date(date).toLocaleDateString("fa-IR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
}

export default async function AdminBlogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireAdminPermission("admin:blog:view");
  const params = await searchParams;
  const rawQ = typeof params.q === "string" ? params.q : "";
  const rawStatus = typeof params.status === "string" ? params.status : "all";
  const rawPage = Number(typeof params.page === "string" ? params.page : "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const [{ stats, reviewQueue, reports, canReview, canModerate }, posts] = await Promise.all([
    getAdminBlogData(actor),
    listAdminPosts(actor, { search: rawQ, status: rawStatus, page }),
  ]);

  const totalPages = Math.max(1, Math.ceil(posts.total / 20));
  const hiddenReason = "فقط برای مدیرانی با مجوز نظارت (admin:blog:moderate)";

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="مدیریت وبلاگ نووا"
        description="صف بازبینی مقاله‌ها، انتشار/بازگرداندن، و رسیدگی به گزارش‌های محتوا. انتشار فقط پس از بازبینی؛ هیچ مقاله‌ای بدون عبور از این صف منتشر نمی‌شود."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <AdminStatCard label="پیش‌نویس‌ها" value={stats.draft} />
        <AdminStatCard label="منتظر بازبینی" value={stats.pendingReview} />
        <AdminStatCard label="منتشرشده" value={stats.published} />
        <AdminStatCard label="مخفی‌شده" value={stats.hidden} />
        <AdminStatCard label="گزارش‌های باز" value={stats.openReports} />
      </div>

      {canReview ? (
        <AdminCard
          title="صف بازبینی"
          description="مقاله‌هایی که برای انتشار ارسال شده‌اند؛ قدیمی‌ترین‌ها اول نمایش داده می‌شوند. «تأیید و انتشار» مقاله را برای همه قابل مشاهده می‌کند."
        >
          {reviewQueue.length === 0 ? (
            <p className="text-sm leading-7 text-muted-foreground">صف بازبینی خالی است؛ مقاله‌ی منتظر بررسی وجود ندارد.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {reviewQueue.map((post) => (
                <li key={post.id} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <Link href={`/blog/author/${post.author.username}`} className="font-semibold text-foreground/80 hover:text-primary">{post.author.displayName}</Link>
                    <span aria-hidden>·</span>
                    <time>{formatDate(post.updatedAt)}</time>
                    <span aria-hidden>·</span>
                    <Link href={`/blog/${post.slug}`} className="hover:text-primary">پیش‌نمایش</Link>
                  </div>
                  <h3 className="mt-1.5 font-extrabold leading-7 text-foreground">{post.title}</h3>
                  {post.excerpt ? <p className="mt-1 text-xs leading-6 text-muted-foreground">{post.excerpt}</p> : null}
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs leading-6 text-foreground/75" dir="auto">{post.bodyMarkdown.slice(0, 400)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ConfirmAction
                      action={publishPostAction}
                      fields={{ postId: post.id }}
                      triggerLabel="تأیید و انتشار"
                      title="انتشار مقاله"
                      description="این مقاله برای همه‌ی کاربران وبلاگ نووا قابل مشاهده می‌شود و نویسنده اعلان می‌گیرد. مطمئن هستید؟"
                      confirmLabel="انتشار"
                    />
                    <ConfirmAction
                      action={rejectPostAction}
                      fields={{ postId: post.id }}
                      triggerLabel="بازگرداندن به پیش‌نویس"
                      title="بازگرداندن مقاله"
                      description="مقاله به‌عنوان پیش‌نویس نزد نویسنده بازمی‌گردد تا اصلاح شود. نویسنده اعلان می‌گیرد. مطمئن هستید؟"
                      confirmLabel="بازگردان"
                      danger
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      ) : null}

      <AdminCard
        title="همه‌ی مقاله‌ها"
        description="جست‌وجو در عنوان و فیلتر بر اساس وضعیت. انتشار فقط از صف بازبینی ممکن است؛ «مخفی» برای حذف محتوا از عموم است."
      >
        <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
          <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
            جست‌وجو در عنوان
            <input name="q" defaultValue={rawQ} maxLength={100} className="field" placeholder="مثلاً TypeScript" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
            وضعیت
            <select name="status" defaultValue={rawStatus} className="field min-h-12">
              <option value="all">همه</option>
              <option value="draft">پیش‌نویس</option>
              <option value="pending_review">منتظر بازبینی</option>
              <option value="published">منتشرشده</option>
              <option value="hidden">مخفی</option>
            </select>
          </label>
          <button type="submit" className="inline-flex min-h-12 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:border-primary/40 hover:text-primary">اعمال</button>
        </form>

        {posts.items.length === 0 ? (
          <p className="text-sm leading-7 text-muted-foreground">نتیجه‌ای با این فیلتر پیدا نشد.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {posts.items.map((post) => {
              const badge = statusBadge[post.status as BlogPostStatus];
              return (
                <li key={post.id} className="flex flex-col gap-2 rounded-xl border border-border/70 bg-surface-elevated/40 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="tabular-nums">{post.likeCount.toLocaleString("fa-IR")} پسند · {post.commentCount.toLocaleString("fa-IR")} کامنت</span>
                    </div>
                    <Link href={`/blog/${post.slug}`} className="mt-1 block truncate text-sm font-bold text-foreground hover:text-primary">{post.title}</Link>
                    <p className="text-[11px] text-muted-foreground">{post.author.displayName} · {formatDate(post.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canReview && post.status === "pending_review" ? (
                      <ConfirmAction
                        action={publishPostAction}
                        fields={{ postId: post.id as string }}
                        triggerLabel="انتشار"
                        title="انتشار مقاله"
                        description="این مقاله برای همه‌ی کاربران وبلاگ نووا قابل مشاهده می‌شود. مطمئن هستید؟"
                        confirmLabel="انتشار"
                      />
                    ) : null}
                    {canModerate ? (
                      <ConfirmAction
                        action={hidePostAction}
                        fields={{ postId: post.id as string }}
                        triggerLabel="مخفی"
                        title="مخفی‌کردن مقاله"
                        description="مقاله از دید عموم پنهان می‌شود و نویسنده اعلان نمی‌گیرد مگر از طریق گزارش. مطمئن هستید؟"
                        confirmLabel="مخفی کن"
                        danger
                        disabledReason={post.status === "hidden" ? "این مقاله قبلاً مخفی شده است." : undefined}
                      />
                    ) : (
                      <p className="text-[11px] text-muted-foreground">{canReview ? "" : hiddenReason}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 ? (
          <div className="mt-4">
            <AdminPagination
              page={page}
              totalPages={totalPages}
              total={posts.total}
              buildHref={(target) => `/admin/blog?q=${encodeURIComponent(rawQ)}&status=${encodeURIComponent(rawStatus)}&page=${target}`}
              itemLabel="مقاله"
              ariaLabel="صفحه‌بندی مقاله‌های وبلاگ نووا مدیریت"
            />
          </div>
        ) : null}
      </AdminCard>

      {canModerate ? (
        <AdminCard
          title="گزارش‌های باز"
          description="گزارش‌های کاربران روی مقاله‌ها و کامنت‌ها، به ترتیب دریافت. «مخفی‌کردن محتوا» مقاله/کامنت را از دید عموم پنهان می‌کند؛ «رد گزارش» بدون اقدام می‌بندد. هر دو در audit_logs ثبت می‌شوند."
        >
          {reports.items.length === 0 ? (
            <p className="flex items-center gap-2 text-sm leading-7 text-muted-foreground"><ShieldAlert className="h-4 w-4" aria-hidden /> گزارش باز وجود ندارد.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {reports.items.map((report) => (
                <li key={report.id} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <Badge variant={report.isAppeal ? "info" : "warning"}>{reasonLabel[report.reason]}</Badge>
                    {report.isAppeal ? <Badge variant="info">اعتراض نویسنده</Badge> : null}
                    <span aria-hidden>·</span>
                    <span>گزارش‌دهنده: {report.reporterName ?? "حساب حذف‌شده"}</span>
                    <span aria-hidden>·</span>
                    <time>{formatDate(report.createdAt)}</time>
                  </div>
                  <p className="mt-2 text-sm font-bold text-foreground">
                    {report.targetType === "post" ? "مقاله" : "کامنت"}: {report.targetTitle ?? <span className="text-muted-foreground">(محتوا پیدا نشد)</span>}
                  </p>
                  {report.details ? <p className="mt-1 text-xs leading-6 text-foreground/80">«{report.details}»</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ConfirmAction
                      action={resolveReportAction}
                      fields={{ reportId: report.id, resolution: "hide_target" }}
                      triggerLabel="مخفی‌کردن محتوا"
                      title="مخفی‌کردن محتوای گزارش‌شده"
                      description={report.targetType === "post" ? "این مقاله از دید عموم پنهان می‌شود." : "این کامنت به‌طور کامل از نمایش عمومی حذف می‌شود."}
                      confirmLabel="مخفی کن"
                      danger
                    />
                    <ConfirmAction
                      action={resolveReportAction}
                      fields={{ reportId: report.id, resolution: "dismiss" }}
                      triggerLabel="رد گزارش"
                      title="رد گزارش"
                      description="گزارش بدون اعمال تغییر بسته می‌شود (مثلاً گزارش نامعتبر یا بی‌مورد)."
                      confirmLabel="رد کن"
                    />
                    <Link href={report.targetType === "post" && report.targetSlug ? `/blog/${report.targetSlug}` : "/blog"} className="text-[11px] text-muted-foreground underline-offset-4 hover:text-primary hover:underline">
                      مشاهده‌ی هدف
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      ) : (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <FileWarning className="h-4 w-4" aria-hidden /> صف گزارش‌ها فقط برای مدیران با مجوز نظارت (admin:blog:moderate) نمایش داده می‌شود.
        </p>
      )}

      <p className="flex items-center gap-2 text-[11px] leading-6 text-muted-foreground">
        <Newspaper className="h-4 w-4 shrink-0" aria-hidden /> همه‌ی اقدام‌های این صفحه (انتشار، بازگرداندن، مخفی، رسیدگی به گزارش) در گزارش عملیات (audit_logs) ثبت می‌شوند. مقاله‌ها حذف نمی‌شوند؛ «مخفی» حذف ایمن است.
        <ScrollText className="h-4 w-4 shrink-0" aria-hidden />
      </p>
    </div>
  );
}
