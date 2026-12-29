import type { Metadata } from "next";
import Link from "next/link";
import { getActiveAccount } from "@/server/authz/account";
import { listEditorialArticles, listFeed } from "@/server/services/blog";
import type { BlogFeed } from "@/server/repositories";
import { BLOG_CATEGORIES, BLOG_CATEGORY_SLUGS } from "@/content/blog-articles/types";
import { PageIntro } from "@/components/layout/page-intro";
import { ButtonLink } from "@/components/ui/button-link";
import { PostCard } from "@/components/blog/post-card";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { cn } from "@/lib/utils";
import { Clock3, PenLine, Rss, Search } from "lucide-react";

export const metadata: Metadata = {
  title: "وبلاگ نووا — مقالات و جامعهٔ کدنوا",
  description:
    "رسانهٔ فناوری کدنوا: مقالات تحریریه دربارهٔ هوش مصنوعی، برنامه‌نویسی، بازار کار، امنیت و ابزار توسعه؛ کنار نوشته‌های جامعهٔ برنامه‌نویسان فارسی.",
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
  const rawCategory = typeof params.category === "string" ? params.category : "";
  const category = BLOG_CATEGORY_SLUGS.includes(rawCategory) ? rawCategory : "";
  const rawSearch = typeof params.search === "string" ? params.search : typeof params.q === "string" ? params.q : "";
  const search = rawSearch.trim().slice(0, 100);
  const filtersActive = Boolean(category || search);

  const access = await getActiveAccount();
  const viewerId = access.status === "active" ? access.account.id : null;

  const [{ feed, result }, editorial] = await Promise.all([
    listFeed(rawFeed, viewerId, page, { category: category || undefined, search: search || undefined, kind: "community" }),
    listEditorialArticles({ category: category || undefined, search: search || undefined }),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / 12));
  const needsLoginForForYou = rawFeed === "foryou" && viewerId === null;
  const [featured, ...moreEditorial] = editorial.items;
  const showFeatured = featured && !filtersActive;

  const buildParams = (overrides: Record<string, string>) => {
    const sp = new URLSearchParams();
    const merged = { feed, category, search, ...overrides };
    for (const [key, value] of Object.entries(merged)) {
      if (value) sp.set(key === "search" ? "search" : key, value);
    }
    const qs = sp.toString();
    return qs ? `/blog?${qs}` : "/blog";
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="رسانهٔ کدنوا"
        title="وبلاگ نووا؛ رسانه و جامعه در یک‌جا"
        description="مقالات تحریریهٔ کدنوا دربارهٔ هوش مصنوعی، مسیر شغلی، امنیت و ابزارهای توسعه — جدا از نوشته‌های جامعه که پس از بازبینی منتشر می‌شوند."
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

      <div className="flex flex-col gap-3">
        <form action="/blog" method="get" role="search" className="flex w-full max-w-xl items-center gap-2">
          {category ? <input type="hidden" name="category" value={category} /> : null}
          <label className="sr-only" htmlFor="blog-search">جست‌وجو در مقالات</label>
          <input
            id="blog-search"
            name="search"
            type="search"
            defaultValue={search}
            placeholder="جست‌وجو در مقاله‌ها… مثلاً «پایتون» یا «امنیت»"
            className="field min-h-11 flex-1"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[1.35rem] border border-primary/40 bg-primary/10 px-4 text-sm font-bold text-primary transition hover:bg-primary/20"
          >
            <Search className="h-4 w-4" aria-hidden /> جست‌وجو
          </button>
        </form>
        <nav aria-label="دسته‌بندی مقالات تحریریه" className="flex flex-wrap gap-1.5">
          <Link
            href={buildParams({ category: "", page: "1" })}
            aria-current={!category ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-semibold transition",
              !category ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            همهٔ دسته‌ها
          </Link>
          {BLOG_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={buildParams({ category: cat.slug, page: "1" })}
              aria-current={category === cat.slug ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-semibold transition",
                category === cat.slug
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              {cat.label}
            </Link>
          ))}
          {filtersActive ? (
            <Link href="/blog" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-muted-foreground hover:text-primary">
              پاک‌کردن فیلترها
            </Link>
          ) : null}
        </nav>
      </div>

      {editorial.items.length > 0 ? (
        <section aria-labelledby="editorial-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="editorial-heading" className="text-xl font-black text-foreground">
                {category ? `تحریریه — ${BLOG_CATEGORIES.find((c) => c.slug === category)?.label ?? ""}` : "مقالات تحریریهٔ کدنوا"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                نوشته‌های تیم رسانهٔ کدنوا با منبع و بازبینی تحریریه؛ جدا از مقالات کاربران.
              </p>
            </div>
            <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Rss className="h-4 w-4" aria-hidden />
              {editorial.total.toLocaleString("fa-IR")} مقالهٔ تحریریه
            </p>
          </div>

          {showFeatured ? (
            <article className="liquid-card overflow-hidden rounded-3xl md:grid md:grid-cols-2">
              <Link href={`/blog/${featured.slug}`} aria-hidden tabIndex={-1} className="block">
                <div
                  role="img"
                  aria-label={featured.title}
                  className="h-56 w-full bg-cover bg-center md:h-full md:min-h-72"
                  style={{ backgroundImage: `url("${featured.coverImage ?? ""}")` }}
                />
              </Link>
              <div className="flex flex-col gap-3 p-6 sm:p-8">
                <p className="text-xs font-bold text-primary">پیشنهاد تحریریه</p>
                <Link href={`/blog/${featured.slug}`}>
                  <h3 className="text-2xl font-black leading-10 text-foreground hover:text-primary">{featured.title}</h3>
                </Link>
                <p className="text-sm leading-7 text-muted-foreground">{featured.excerpt}</p>
                <p className="mt-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock3 className="h-4 w-4" aria-hidden />
                  {(featured.readingMinutes ?? 1).toLocaleString("fa-IR")} دقیقه مطالعه · {featured.author.displayName}
                </p>
              </div>
            </article>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(showFeatured ? moreEditorial : editorial.items).slice(0, showFeatured ? 6 : 12).map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      ) : filtersActive ? (
        <p className="rounded-[1.75rem] border border-dashed border-border p-6 text-center text-sm leading-7 text-muted-foreground" role="status">
          در مقالات تحریریه با این فیلتر چیزی پیدا نشد. دسته یا عبارت دیگری امتحان کنید.
        </p>
      ) : null}

      <section aria-labelledby="community-heading" className="flex flex-col gap-4 border-t border-border pt-8">
        <div>
          <h2 id="community-heading" className="text-xl font-black text-foreground">نوشته‌های جامعه</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            مقالات کاربران کدنوا پس از بازبینی منتشر می‌شوند و با برچسب «مقالهٔ کاربر» از تحریریه جدا هستند.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="مرتب‌سازی فید" className="flex gap-1.5">
            {FEED_TABS.map((tab) => {
              const active = tab.id === feed;
              return (
                <Link
                  key={tab.id}
                  href={buildParams({ feed: tab.id, page: "1" })}
                  aria-current={active ? "page" : undefined}
                  title={tab.hint}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-[1.35rem] border px-4 text-sm font-semibold transition-colors",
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
            {result.total.toLocaleString("fa-IR")} مقالهٔ نمایشی
          </p>
        </div>

        {needsLoginForForYou ? (
          <p className="rounded-[1.75rem] border border-dashed border-border p-4 text-sm text-muted-foreground">
            فید «برای شما» بر اساس نویسندگانی است که دنبال می‌کنید؛ برای دیدن آن <Link className="text-primary hover:underline" href="/login?callbackUrl=/blog?feed=foryou">وارد شوید</Link>. فعلاً تازه‌ترین‌ها نمایش داده می‌شود.
          </p>
        ) : null}

        {feed === "foryou" && viewerId !== null && result.items.length === 0 ? (
          <p className="rounded-[1.75rem] border border-dashed border-border p-6 text-sm leading-7 text-muted-foreground">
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
          <p className="rounded-[1.75rem] border border-dashed border-border p-8 text-center text-sm leading-7 text-muted-foreground">
            {filtersActive
              ? "با این جست‌وجو/فیلتر مقاله‌ای پیدا نشد."
              : <>هنوز مقاله‌ای منتشر نشده است. اگر علاقه‌مند به نوشتن هستید،{" "}
                <Link href="/blog/new" className="text-primary hover:underline">اولین مقاله را بنویسید</Link>.</>}
          </p>
        ) : null}

        {totalPages > 1 ? (
          <AdminPagination
            page={page}
            totalPages={totalPages}
            total={result.total}
            buildHref={(target) => buildParams({ page: String(target) })}
            itemLabel="مقاله"
            ariaLabel="صفحه‌بندی فید وبلاگ نووا"
          />
        ) : null}
      </section>
    </main>
  );
}
