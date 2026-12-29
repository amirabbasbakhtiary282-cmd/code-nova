import Link from "next/link";
import { Clock3, Heart, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { blogCategoryLabel, estimateReadingMinutes } from "@/content/blog-articles/types";
import type { BlogPostSummary } from "@/server/services/blog";
import { cn } from "@/lib/utils";

const statusLabel: Record<string, string> = {
  draft: "پیش‌نویس",
  pending_review: "منتظر بازبینی",
  published: "منتشرشده",
  hidden: "مخفی",
};

function formatDate(date: Date | null): string | null {
  if (!date) return null;
  return new Date(date).toLocaleDateString("fa-IR", { day: "numeric", month: "long", year: "numeric" });
}

/** Article card shared by the feeds, the author page and /blog/me. */
export function PostCard({ post, showStatus = false }: { post: BlogPostSummary; showStatus?: boolean }) {
  const date = formatDate(post.publishedAt ?? post.createdAt);
  const isEditorial = post.kind === "editorial";
  const readingMinutes = post.readingMinutes ?? (isEditorial ? estimateReadingMinutes(post.excerpt + " " + post.title) : null);

  return (
    <article
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-border bg-surface transition",
        isEditorial ? "liquid-card hover-lift" : "hover:border-primary/30",
      )}
    >
      {isEditorial && post.coverImage ? (
        <Link href={`/blog/${post.slug}`} aria-hidden tabIndex={-1} className="block">
          <div
            role="img"
            aria-label={post.title}
            className="aspect-[1200/630] w-full bg-cover bg-center"
            style={{ backgroundImage: `url("${post.coverImage}")` }}
          />
        </Link>
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <Link href={`/blog/author/${post.author.username}`} className="font-semibold text-foreground/80 hover:text-primary">
            {post.author.displayName}
          </Link>
          <span aria-hidden>·</span>
          {date ? <time>{date}</time> : null}
          {isEditorial ? (
            <>
              <Badge variant="primary">رسانهٔ کدنوا</Badge>
              {post.category ? <Badge variant="neutral">{blogCategoryLabel(post.category)}</Badge> : null}
              {readingMinutes ? (
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden /> {readingMinutes.toLocaleString("fa-IR")} دقیقه مطالعه
                </span>
              ) : null}
            </>
          ) : (
            <Badge variant="neutral">مقالهٔ کاربر</Badge>
          )}
          {showStatus ? <Badge variant="neutral">{statusLabel[post.status] ?? post.status}</Badge> : null}
        </div>
        <Link href={`/blog/${post.slug}`} className="group">
          <h2 className="text-lg font-extrabold leading-8 text-foreground group-hover:text-primary">{post.title}</h2>
        </Link>
        {post.excerpt ? <p className="line-clamp-2 text-sm leading-7 text-muted-foreground">{post.excerpt}</p> : null}
        {isEditorial && post.tags && post.tags.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="برچسب‌ها">
            {post.tags.slice(0, 3).map((tag) => (
              <li key={tag}>
                <Link
                  href={`/blog?search=${encodeURIComponent(tag)}`}
                  className="inline-block rounded-full border border-border bg-surface-elevated px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary"
                >
                  {tag}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex items-center gap-4 pt-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><Heart className="h-4 w-4" aria-hidden /> {post.likeCount.toLocaleString("fa-IR")}</span>
          <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4" aria-hidden /> {post.commentCount.toLocaleString("fa-IR")}</span>
        </div>
      </div>
    </article>
  );
}
