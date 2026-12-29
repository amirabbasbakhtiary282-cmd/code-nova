"use client";

import Link from "next/link";
import { BrandMark } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

/**
 * Standard route error boundary — matches the 404 design language (same brand
 * mark, surfaces and spacing tokens). Never leaks the underlying error detail
 * to the user; `digest` is the only safe identifier shown for support.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="page-container page-container--narrow grid min-h-[60vh] place-items-center text-center">
      <section className="surface-card w-full p-8 sm:p-12">
        <BrandMark size={72} className="mx-auto" />
        <p className="mt-5 text-6xl font-extrabold tracking-tight text-primary">۵۰۰</p>
        <h1 className="mt-3 text-2xl font-bold text-foreground">مشکلی پیش آمد</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          در بارگذاری این صفحه خطایی رخ داد. می‌توانید دوباره تلاش کنید؛ اگر ادامه داشت،
          با ذکر کد زیر به پشتیبانی خبر دهید.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-xs text-muted-foreground" dir="ltr">
            {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" onClick={() => reset()}>
            تلاش دوباره
          </Button>
          <Link
            href="/"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            بازگشت به خانه
          </Link>
        </div>
      </section>
    </main>
  );
}
