import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PenLine } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import { PageIntro } from "@/components/layout/page-intro";
import { PostForm } from "@/components/blog/post-form";

export const metadata: Metadata = {
  title: "نوشتن مقاله — وبلاگ نووا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function NewBlogPostPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/blog/new");
  }
  if (access.status === "disabled") {
    redirect("/dashboard");
  }

  const profile = await getRepositories().blog.getProfileByUserId(access.account.id);
  if (!profile) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
        <PageIntro
          eyebrow="وبلاگ نووا"
          title="اول پروفایل نویسنده‌تان را بسازید"
          description="برای انتشار مقاله در وبلاگ نووا، یک پروفایل نویسنده با نام کاربری لازم است."
        />
        <Link
          href="/blog/me"
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-[1.35rem] border border-primary/40 bg-primary/10 px-5 text-sm font-bold text-primary hover:bg-primary/15"
        >
          <PenLine className="h-4 w-4" aria-hidden /> ساخت پروفایل نویسنده (/blog/me)
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="وبلاگ نووا"
        title="نوشتن مقاله‌ی جدید"
        description="Markdown پشتیبانی می‌شود. پس از «ارسال برای بازبینی»، یک عضو تیم مقاله را بازبینی و منتشر می‌کند."
      />
      <PostForm mode="create" initialValues={{ title: "", excerpt: "", bodyMarkdown: "" }} />
    </main>
  );
}
