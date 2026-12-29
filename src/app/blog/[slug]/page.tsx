import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock3, ExternalLink, Heart, MessageCircle, PlayCircle, User } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { can } from "@/server/authz/permissions";
import { getRepositories } from "@/server/repositories";
import { getPostForViewer, listComments, listRelatedPosts } from "@/server/services/blog";
import { blogCategoryLabel, extractToc } from "@/content/blog-articles/types";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { BlogMarkdown } from "@/components/blog/markdown";
import { PostCard } from "@/components/blog/post-card";
import { ReadingProgressBar, ShareButtons, TableOfContents } from "@/components/blog/article-tools";
import { CommentsSection } from "@/components/blog/comments";
import { LikeButton } from "@/components/blog/like-button";
import { ReportPostButton } from "@/components/blog/report-button";

export const dynamic = "force-dynamic";

async function loadPost(slug: string) {
  const access = await getActiveAccount();
  const viewerId = access.status === "active" ? access.account.id : null;
  let canModerate = false;
  if (viewerId !== null) {
    const roles = await getRepositories().roles.listRolesForUser(viewerId);
    canModerate = can(roles, "admin:blog:review") || can(roles, "admin:blog:moderate");
  }
  const post = await getPostForViewer(slug, viewerId, canModerate);
  return { post, viewerId, canModerate };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { post } = await loadPost(slug);
  if (!post || post.status !== "published") {
    return { title: "مقاله — وبلاگ نووا", robots: { index: false, follow: false } };
  }
  const description = post.excerpt || post.title;
  return {
    title: `${post.title} — وبلاگ نووا`,
    description,
    keywords: post.tags && post.tags.length ? post.tags.join(", ") : undefined,
    openGraph: {
      title: post.title,
      description,
      type: "article",
      publishedTime: (post.publishedAt ?? post.createdAt).toISOString(),
      authors: [post.author.displayName],
      ...(post.coverImage ? { images: [{ url: post.coverImage, width: 1200, height: 630, alt: post.title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      ...(post.coverImage ? { images: [post.coverImage] } : {}),
    },
  };
}

const statusLabel: Record<string, string> = {
  draft: "این مقاله پیش‌نویس است و فقط شما و تیم نظارت آن را می‌بینید.",
  pending_review: "این مقاله منتظر بازبینی است و هنوز برای عموم قابل مشاهده نیست.",
  hidden: "این مقاله توسط تیم نظارت مخفی شده است.",
};

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { post, viewerId, canModerate } = await loadPost(slug);
  if (!post) notFound();

  const [comments, related] = await Promise.all([
    listComments(post.id),
    post.status === "published" ? listRelatedPosts(post, 3) : Promise.resolve([]),
  ]);
  const isAuthenticated = viewerId !== null;
  const canInteract = isAuthenticated && post.status === "published";
  const liked = canInteract ? await getRepositories().blog.isLikedBy(post.id, viewerId) : false;
  const publishedDate = post.publishedAt ?? post.createdAt;
  const isEditorial = post.kind === "editorial";
  const toc = extractToc(post.bodyMarkdown);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt || post.title,
    ...(post.coverImage ? { image: post.coverImage } : {}),
    datePublished: publishedDate.toISOString(),
    author: { "@type": "Person", name: post.author.displayName },
    publisher: { "@type": "Organization", name: "CodeNova" },
    inLanguage: "fa",
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <ReadingProgressBar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      {post.status !== "published" ? (
        <p className="rounded-[1.75rem] border border-warning/40 bg-warning/10 p-4 text-sm leading-7 text-warning" role="status">
          {statusLabel[post.status] ?? post.status}
          {canModerate ? " (نمایش به‌عنوان عضو تیم نظارت)" : ""}
        </p>
      ) : null}

      <header className="flex flex-col gap-4">
        <Link href="/blog" className="text-sm text-muted-foreground hover:text-primary">← وبلاگ نووا</Link>
        <h1 className="max-w-3xl text-2xl font-black leading-10 text-foreground sm:text-3xl sm:leading-[1.4]">{post.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <Link href={`/blog/author/${post.author.username}`} className="inline-flex items-center gap-1.5 font-semibold text-foreground/85 hover:text-primary">
            <User className="h-4 w-4" aria-hidden /> {post.author.displayName}
          </Link>
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden /> <time dateTime={publishedDate.toISOString()}>{publishedDate.toLocaleDateString("fa-IR", { day: "numeric", month: "long", year: "numeric" })}</time></span>
          {post.readingMinutes ? (
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" aria-hidden /> {post.readingMinutes.toLocaleString("fa-IR")} دقیقه مطالعه</span>
          ) : null}
          <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4" aria-hidden /> {post.commentCount.toLocaleString("fa-IR")} کامنت</span>
          <span className="inline-flex items-center gap-1.5"><Heart className="h-4 w-4" aria-hidden /> {post.likeCount.toLocaleString("fa-IR")} پسند</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isEditorial ? <Badge variant="primary">رسانهٔ کدنوا (تحریریه)</Badge> : <Badge variant="neutral">مقالهٔ کاربر</Badge>}
          {post.category ? (
            <Link href={`/blog?category=${encodeURIComponent(post.category)}`}>
              <Badge variant="neutral">{blogCategoryLabel(post.category)}</Badge>
            </Link>
          ) : null}
          {post.status !== "published" ? <Badge variant="warning">{post.status === "draft" ? "پیش‌نویس" : post.status === "pending_review" ? "منتظر بازبینی" : "مخفی"}</Badge> : null}
          <span className="ms-auto">
            <ShareButtons title={post.title} />
          </span>
        </div>
        {post.tags && post.tags.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="برچسب‌های مقاله">
            {post.tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={`/blog?search=${encodeURIComponent(tag)}`}
                  className="inline-block rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary"
                >
                  {tag}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </header>

      {post.coverImage ? (
        <div
          role="img"
          aria-label={post.title}
          className="liquid-card aspect-[1200/630] w-full overflow-hidden rounded-3xl bg-cover bg-center"
          style={{ backgroundImage: `url("${post.coverImage}")` }}
        />
      ) : null}

      {toc.length > 1 ? (
        <details className="rounded-[1.75rem] border border-border bg-surface p-4 lg:hidden">
          <summary className="cursor-pointer text-sm font-bold text-foreground">فهرست مطالب مقاله</summary>
          <ul className="mt-3 space-y-1.5">
            {toc.map((entry) => (
              <li key={entry.id} className={entry.level === 3 ? "ps-4" : ""}>
                <a href={`#${entry.id}`} className="block py-1 text-sm text-muted-foreground hover:text-primary">
                  {entry.text}
                </a>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className={toc.length > 1 ? "grid items-start gap-8 lg:grid-cols-[240px_minmax(0,1fr)]" : ""}>
        {toc.length > 1 ? (
          <aside className="hidden lg:block">
            <TableOfContents entries={toc} />
          </aside>
        ) : null}
        <div className="min-w-0">
          <article className="border-t border-border pt-6">
            <BlogMarkdown>{post.bodyMarkdown}</BlogMarkdown>
          </article>

          {post.videoUrl ? (
            <p className="mt-8">
              <a
                href={post.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-[1.35rem] border border-border bg-surface px-4 text-sm font-bold text-foreground transition hover:border-primary/40 hover:text-primary"
              >
                <PlayCircle className="h-5 w-5" aria-hidden /> ویدئوی مرتبط با این مقاله در YouTube
              </a>
            </p>
          ) : null}

          {post.sources && post.sources.length > 0 ? (
            <section aria-labelledby="article-sources" className="mt-8 rounded-[1.75rem] border border-border bg-surface p-5">
              <h2 id="article-sources" className="text-base font-extrabold text-foreground">منابع</h2>
              <ul className="mt-3 space-y-2 text-sm leading-7">
                {post.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-start gap-1.5 font-semibold text-primary hover:underline"
                    >
                      <ExternalLink className="mt-1.5 h-4 w-4 shrink-0" aria-hidden />
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                ادعاهای فنی/Factual این مقاله بر اساس منابع رسمی بالا نوشته شده است؛ قیمت‌ها و وضعیت ابزارها را پیش از تصمیم‌گیری در همان منابع بررسی کنید.
              </p>
            </section>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <User className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-foreground">
                  <Link href={`/blog/author/${post.author.username}`} className="hover:text-primary">
                    {post.author.displayName}
                  </Link>
                </p>
                <p className="text-xs text-muted-foreground">
                  {isEditorial ? "تحریریهٔ رسانهٔ کدنوا — محتوای آموزشی با منبع رسمی" : "نویسندهٔ جامعهٔ کدنوا"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LikeButton postId={post.id} slug={post.slug} initialLiked={liked} initialCount={post.likeCount} disabled={!canInteract} />
              {isAuthenticated ? (
                <ReportPostButton postId={post.id} postTitle={post.title} isAuthor={viewerId === post.authorId} />
              ) : null}
              {viewerId === post.authorId && (post.status === "draft" || post.status === "pending_review") ? (
                <ButtonLink href={`/blog/edit/${post.id}`} variant="outline" size="sm">ویرایش مقاله</ButtonLink>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="related-heading" className="border-t border-border pt-8">
          <h2 id="related-heading" className="text-lg font-black text-foreground">مقالات مرتبط</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <PostCard key={item.id} post={item} />
            ))}
          </div>
        </section>
      ) : null}

      <CommentsSection postId={post.id} postSlug={post.slug} initialComments={comments} isAuthenticated={canInteract} />
    </main>
  );
}
