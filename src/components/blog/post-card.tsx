import Link from "next/link";
import { Heart, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { BlogPostSummary } from "@/server/services/blog";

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
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/30">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <Link href={`/blog/author/${post.author.username}`} className="font-semibold text-foreground/80 hover:text-primary">
          {post.author.displayName}
        </Link>
        <span aria-hidden>·</span>
        {date ? <time>{date}</time> : null}
        {showStatus ? <Badge variant="neutral">{statusLabel[post.status] ?? post.status}</Badge> : null}
      </div>
      <Link href={`/blog/${post.slug}`} className="group">
        <h2 className="text-lg font-extrabold leading-8 text-foreground group-hover:text-primary">{post.title}</h2>
      </Link>
      {post.excerpt ? <p className="line-clamp-2 text-sm leading-7 text-muted-foreground">{post.excerpt}</p> : null}
      <div className="mt-auto flex items-center gap-4 pt-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><Heart className="h-4 w-4" aria-hidden /> {post.likeCount.toLocaleString("fa-IR")}</span>
        <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4" aria-hidden /> {post.commentCount.toLocaleString("fa-IR")}</span>
      </div>
    </article>
  );
}
