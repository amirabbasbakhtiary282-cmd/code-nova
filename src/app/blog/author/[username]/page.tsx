import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { can } from "@/server/authz/permissions";
import { getRepositories } from "@/server/repositories";
import { getAuthorPage, BLOG_PAGE_SIZE } from "@/server/services/blog";
import { FollowButton } from "@/components/blog/follow-button";
import { PostCard } from "@/components/blog/post-card";
import { AdminPagination } from "@/components/admin/admin-pagination";

export const dynamic = "force-dynamic";

async function loadAuthor(params: Promise<{ username: string }>, searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const { username } = await params;
  const qp = await searchParams;
  const rawPage = Number(typeof qp.page === "string" ? qp.page : "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const access = await getActiveAccount();
  const viewerId = access.status === "active" ? access.account.id : null;
  let canModerate = false;
  if (viewerId !== null) {
    const roles = await getRepositories().roles.listRolesForUser(viewerId);
    canModerate = can(roles, "admin:blog:review") || can(roles, "admin:blog:moderate");
  }
  const data = await getAuthorPage(username.toLowerCase(), viewerId, canModerate, page);
  return { data, page, viewerId };
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ username: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { data } = await loadAuthor(params, searchParams);
  if (!data) return { title: "نویسنده — وبلاگ نووا", robots: { index: false, follow: false } };
  return {
    title: `${data.profile.displayName} (@${data.profile.username}) — وبلاگ نووا`,
    description: data.profile.bio || `مقالات ${data.profile.displayName} در وبلاگ نووا`,
  };
}

export default async function BlogAuthorPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { data, page, viewerId } = await loadAuthor(params, searchParams);
  if (!data) notFound();

  const { profile, followerCount, followingCount, viewerFollows, posts } = data;
  const totalPages = Math.max(1, Math.ceil(posts.total / BLOG_PAGE_SIZE));
  const isSelf = viewerId === profile.userId;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6">
      <Link href="/blog" className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> وبلاگ نووا
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-2xl font-black text-primary">
            {profile.displayName.trim().charAt(0).toUpperCase() || "ن"}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-foreground">{profile.displayName}</h1>
            <p dir="ltr" className="mt-0.5 text-sm text-muted-foreground">@{profile.username}</p>
            {profile.bio ? <p className="mt-2 max-w-prose text-sm leading-7 text-foreground/85">{profile.bio}</p> : null}
            <p className="mt-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="h-4 w-4" aria-hidden />
              <span className="tabular-nums">{followerCount.toLocaleString("fa-IR")} دنبال‌کننده · {followingCount.toLocaleString("fa-IR")} دنبال‌شده</span>
            </p>
          </div>
        </div>
        <div className="shrink-0">
          {isSelf ? (
            <Link href="/blog/me" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:border-primary/40 hover:text-primary">
              ویرایش پروفایل
            </Link>
          ) : (
            <FollowButton authorUserId={profile.userId} initialFollowing={viewerFollows} disabled={viewerId === null} />
          )}
        </div>
      </header>

      <section aria-labelledby="author-posts" className="flex flex-col gap-4">
        <h2 id="author-posts" className="text-lg font-extrabold text-foreground">مقالات</h2>
        {posts.items.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {posts.items.map((post) => (
              <PostCard key={post.id} post={post} showStatus={isSelf} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            هنوز مقاله‌ای از این نویسنده منتشر نشده است.
          </p>
        )}
        {totalPages > 1 ? (
          <AdminPagination
            page={page}
            totalPages={totalPages}
            total={posts.total}
            buildHref={(target) => `/blog/author/${profile.username}?page=${target}`}
            itemLabel="مقاله"
            ariaLabel="صفحه‌بندی مقالات نویسنده"
          />
        ) : null}
      </section>
    </main>
  );
}
