import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Flag, Heart, MessageCircle, User } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { can } from "@/server/authz/permissions";
import { getRepositories } from "@/server/repositories";
import { getPostForViewer, listComments } from "@/server/services/blog";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { BlogMarkdown } from "@/components/blog/markdown";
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
  return {
    title: `${post.title} — وبلاگ نووا`,
    description: post.excerpt || post.title,
    openGraph: { title: post.title, description: post.excerpt || post.title, type: "article" },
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

  const comments = await listComments(post.id);
  const isAuthenticated = viewerId !== null;
  const canInteract = isAuthenticated && post.status === "published";
  const liked = canInteract ? await getRepositories().blog.isLikedBy(post.id, viewerId) : false;
  const publishedDate = post.publishedAt ?? post.createdAt;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      {post.status !== "published" ? (
        <p className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm leading-7 text-warning" role="status">
          {statusLabel[post.status] ?? post.status}
          {canModerate ? " (نمایش به‌عنوان عضو تیم نظارت)" : ""}
        </p>
      ) : null}

      <header className="flex flex-col gap-4">
        <Link href="/blog" className="text-sm text-muted-foreground hover:text-primary">← وبلاگ نووا</Link>
        <h1 className="text-2xl font-black leading-10 text-foreground sm:text-3xl sm:leading-[1.4]">{post.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <Link href={`/blog/author/${post.author.username}`} className="inline-flex items-center gap-1.5 font-semibold text-foreground/85 hover:text-primary">
            <User className="h-4 w-4" aria-hidden /> {post.author.displayName}
          </Link>
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden /> <time>{new Date(publishedDate).toLocaleDateString("fa-IR", { day: "numeric", month: "long", year: "numeric" })}</time></span>
          <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4" aria-hidden /> {post.commentCount.toLocaleString("fa-IR")} کامنت</span>
          <span className="inline-flex items-center gap-1.5"><Heart className="h-4 w-4" aria-hidden /> {post.likeCount.toLocaleString("fa-IR")} پسند</span>
        </div>
        {post.status !== "published" ? <Badge variant="warning">{post.status === "draft" ? "پیش‌نویس" : post.status === "pending_review" ? "منتظر بازبینی" : "مخفی"}</Badge> : null}
      </header>

      <article className="border-t border-border pt-6">
        <BlogMarkdown>{post.bodyMarkdown}</BlogMarkdown>
      </article>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <LikeButton postId={post.id} slug={post.slug} initialLiked={liked} initialCount={post.likeCount} disabled={!canInteract} />
        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <ReportPostButton postId={post.id} postTitle={post.title} isAuthor={viewerId === post.authorId} />
          ) : null}
          {viewerId === post.authorId && (post.status === "draft" || post.status === "pending_review") ? (
            <ButtonLink href={`/blog/edit/${post.id}`} variant="outline" size="sm">ویرایش مقاله</ButtonLink>
          ) : null}
        </div>
      </div>

      <CommentsSection postId={post.id} postSlug={post.slug} initialComments={comments} isAuthenticated={canInteract} />
    </main>
  );
}
