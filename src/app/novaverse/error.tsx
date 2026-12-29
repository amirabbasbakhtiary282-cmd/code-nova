"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function NovaVerseError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[novaverse] render failed", error.name);
  }, [error]);

  return (
    <div className="surface-card mx-auto max-w-xl p-6 text-center" role="alert">
      <p className="text-lg font-extrabold text-foreground">نواورس این صفحه را نتوانست بسازد</p>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        پیشرفتت در پایگاه داده امن است؛ فقط نمایش این بخش خطا داد. یک بار دیگر تلاش کن.
      </p>
      <div className="mt-4 flex justify-center">
        <Button onClick={() => reset()} size="sm">
          تلاش دوباره
        </Button>
      </div>
    </div>
  );
}
