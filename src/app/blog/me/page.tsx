import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PenLine } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import { listOwnPosts } from "@/server/services/blog";
import { PageIntro } from "@/components/layout/page-intro";
import { ButtonLink } from "@/components/ui/button-link";
import { Badge } from "@/components/ui/badge";
import { ProfileForm } from "@/components/blog/profile-form";
import type { BlogPostStatus } from "@/server/repositories";

export const metadata: Metadata = {
  title: "پروفایل نویسنده‌ی من — وبلاگ نووا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const statusBadge: Record<BlogPostStatus, { label: string; variant: "neutral" | "warning" | "success" | "error" }> = {
  draft: { label: "پیش‌نویس", variant: "neutral" },
  pending_review: { label: "منتظر بازبینی", variant: "warning" },
  published: { label: "منتشرشده", variant: "success" },
  hidden: { label: "مخفی‌شده", variant: "error" },
};

export default async function OwnBlogPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/blog/me");
  }
  if (access.status === "disabled") {
    redirect("/dashboard");
  }

  const repos = getRepositories();
  const [profile, posts] = await Promise.all([
    repos.blog.getProfileByUserId(access.account.id),
    listOwnPosts(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="وبلاگ نووا"
        title="پروفایل نویسنده‌ی من"
        description="نام کاربری شما آدرس پروفایل عمومی‌تان است (/blog/author/username). انتشار مقالات پس از بازبینی انجام می‌شود."
        actions={
          profile ? (
            <ButtonLink href="/blog/new" size="sm">
              <PenLine className="h-4 w-4" aria-hidden /> مقاله‌ی جدید
            </ButtonLink>
          ) : undefined
        }
      />

      <section aria-labelledby="profile-heading" className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h2 id="profile-heading" className="text-base font-extrabold text-foreground">پروفایل عمومی</h2>
        <div className="mt-4">
          <ProfileForm
            initialValues={{
              username: profile?.username ?? "",
              displayName: profile?.displayName ?? (access.account.name ?? ""),
              bio: profile?.bio ?? "",
            }}
          />
        </div>
      </section>

      <section aria-labelledby="my-posts-heading" className="flex flex-col gap-4">
        <h2 id="my-posts-heading" className="text-lg font-extrabold text-foreground">مقالات من</h2>
        {posts.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-sm leading-7 text-muted-foreground">
            هنوز مقاله‌ای ننوشته‌اید.{" "}
            {profile ? (
              <Link href="/blog/new" className="text-primary hover:underline">اولین مقاله را شروع کنید</Link>
            ) : (
              "اول پروفایل را ذخیره کنید، سپس نوشتن را شروع کنید."
            )}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {posts.map((post) => {
              const badge = statusBadge[post.status];
              const editable = post.status === "draft" || post.status === "pending_review";
              return (
                <li key={post.id} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {post.likeCount.toLocaleString("fa-IR")} پسند · {post.commentCount.toLocaleString("fa-IR")} کامنت
                      </span>
                    </div>
                    <Link href={`/blog/${post.slug}`} className="mt-1.5 block truncate font-bold text-foreground hover:text-primary">
                      {post.title}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {editable ? (
                      <Link href={`/blog/edit/${post.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary">
                        ویرایش
                      </Link>
                    ) : null}
                    <Link href={`/blog/${post.slug}`} className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary">
                      مشاهده
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
