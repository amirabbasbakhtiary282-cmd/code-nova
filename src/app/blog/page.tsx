import type { Metadata } from "next";
import Link from "next/link";
import { getActiveAccount } from "@/server/authz/account";
import { listFeed } from "@/server/services/blog";
import type { BlogFeed } from "@/server/repositories";
import { PageIntro } from "@/components/layout/page-intro";
import { ButtonLink } from "@/components/ui/button-link";
import { PostCard } from "@/components/blog/post-card";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { cn } from "@/lib/utils";
import { PenLine, Rss } from "lucide-react";

export const metadata: Metadata = {
  title: "وبلاگ نووا — کدنوا",
  description: "مقالات فارسی مهندسان و یادگیرندگان کدنوا درباره‌ی برنامه‌نویسی، یادگیری و مسیرهای شغلی.",
};

export const dynamic = "force-dynamic";

const FEED_TABS: Array<{ id: BlogFeed; label: string; hint: string }> = [
  { id: "latest", label: "تازه‌ترین", hint: "بر اساس زمان انتشار" },
  { id: "popular", label: "محبوب‌ترین", hint: "بر اساس تعداد پسندها" },
  { id: "foryou", label: "برای شما", hint: "از نویسندگانی که دنبال می‌کنید" },
];

export default async function BlogFeedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawFeed = typeof params.feed === "string" ? params.feed : "latest";
  const rawPage = Number(typeof params.page === "string" ? params.page : "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const access = await getActiveAccount();
  const viewerId = access.status === "active" ? access.account.id : null;

  const { feed, result } = await listFeed(rawFeed, viewerId, page);
  const totalPages = Math.max(1, Math.ceil(result.total / 12));
  const needsLoginForForYou = rawFeed === "foryou" && viewerId === null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="وبلاگ نووا"
        title="مقالات جامعه‌ی کدنوا"
        description="تجربه‌ها و یادداشت‌های برنامه‌نویسان فارسی؛ از یادگیری تا مسیر شغلی. انتشار پس از بازبینی انجام می‌شود."
        actions={
          viewerId !== null ? (
            <ButtonLink href="/blog/new" size="sm">
              <PenLine className="h-4 w-4" aria-hidden /> نوشتن مقاله
            </ButtonLink>
          ) : (
            <ButtonLink href="/login?callbackUrl=/blog/new" variant="outline" size="sm">
              ورود برای نوشتن
            </ButtonLink>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="مرتب‌سازی فید" className="flex gap-1.5">
          {FEED_TABS.map((tab) => {
            const active = tab.id === feed;
            return (
              <Link
                key={tab.id}
                href={`/blog?feed=${tab.id}`}
                aria-current={active ? "page" : undefined}
                title={tab.hint}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold transition-colors",
                  active
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Rss className="h-4 w-4" aria-hidden />
          {result.total.toLocaleString("fa-IR")} مقاله منتشرشده
        </p>
      </div>

      {needsLoginForForYou ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          فید «برای شما» بر اساس نویسندگانی است که دنبال می‌کنید؛ برای دیدن آن <Link className="text-primary hover:underline" href="/login?callbackUrl=/blog?feed=foryou">وارد شوید</Link>. فعلاً تازه‌ترین‌ها نمایش داده می‌شود.
        </p>
      ) : null}

      {feed === "foryou" && viewerId !== null && result.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm leading-7 text-muted-foreground">
          هنوز نویسندگانی را دنبال نکرده‌اید. به صفحه‌ی یک نویسنده بروید و «دنبال کردن» را بزنید؛ مقالات آن‌ها اینجا ظاهر می‌شوند.{" "}
          <Link href="/blog?feed=latest" className="text-primary hover:underline">تازه‌ترین مقالات</Link>
        </p>
      ) : null}

      {result.items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      ) : feed !== "foryou" ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm leading-7 text-muted-foreground">
          هنوز مقاله‌ای منتشر نشده است. اگر علاقه‌مند به نوشتن هستید،{" "}
          <Link href="/blog/new" className="text-primary hover:underline">اولین مقاله را بنویسید</Link>.
        </p>
      ) : null}

      {totalPages > 1 ? (
        <AdminPagination
          page={page}
          totalPages={totalPages}
          total={result.total}
          buildHref={(target) => `/blog?feed=${feed}&page=${target}`}
          itemLabel="مقاله"
          ariaLabel="صفحه‌بندی فید وبلاگ نووا"
        />
      ) : null}
    </main>
  );
}
