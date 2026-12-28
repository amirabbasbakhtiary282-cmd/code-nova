import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import { PageIntro } from "@/components/layout/page-intro";
import { PostForm } from "@/components/blog/post-form";

export const metadata: Metadata = {
  title: "ویرایش مقاله — وبلاگ نووا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect(`/login?callbackUrl=/blog/edit/${id}`);
  }
  if (access.status === "disabled") {
    redirect("/dashboard");
  }

  const post = await getRepositories().blog.getPostById(id);
  if (!post || post.authorId !== access.account.id) {
    // Same response for missing and someone else's post: no existence leak.
    notFound();
  }
  if (post.status !== "draft" && post.status !== "pending_review") {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
        <PageIntro
          eyebrow="وبلاگ نووا"
          title="این مقاله دیگر قابل ویرایش نیست"
          description="مقاله‌های منتشرشده یا مخفی‌شده را فقط تیم نظارت می‌تواند تغییر دهد؛ برای اعتراض از گزینه‌ی «گزارش» در صفحه‌ی مقاله استفاده کنید."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="وبلاگ نووا"
        title="ویرایش مقاله"
        description="تغییرات را ذخیره کنید یا برای بازبینی بفرستید."
      />
      <PostForm
        mode="edit"
        postId={post.id}
        statusLabel={post.status === "pending_review" ? "این مقاله در صف بازبینی است" : "پیش‌نویس"}
        initialValues={{ title: post.title, excerpt: post.excerpt, bodyMarkdown: post.bodyMarkdown }}
      />
    </main>
  );
}
