"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SkipForward, Undo2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { setActivePathAction, toggleSkipCourseAction } from "./actions";

export function ActivePathSelect({ value, paths }: { value: string | null; paths: Array<{ slug: string; title: string }> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-semibold">مسیر اصلی من</span>
      {error ? <Alert variant="error" className="mb-2">{error}</Alert> : null}
      <select
        className="field w-full"
        value={value ?? ""}
        disabled={pending}
        onChange={(event) =>
          startTransition(async () => {
            const result = await setActivePathAction(event.target.value);
            if (!result.ok) setError(result.error ?? "خطا");
            else {
              setError(null);
              router.refresh();
            }
          })
        }
      >
        <option value="">خودکار — بر اساس پیشرفتم</option>
        {paths.map((path) => (
          <option key={path.slug} value={path.slug}>{path.title}</option>
        ))}
      </select>
    </label>
  );
}

export function SkipCourseButton({ slug, skipped }: { slug: string; skipped: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await toggleSkipCourseAction(slug, !skipped);
            if (!result.ok) setError(result.error ?? "خطا");
            else {
              setError(null);
              router.refresh();
            }
          })
        }
        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
        title={skipped ? "برگرداندن دوره به حالت عادی" : "این دوره را بلدم — رد کن"}
      >
        {skipped ? <Undo2 className="h-3.5 w-3.5" aria-hidden /> : <SkipForward className="h-3.5 w-3.5" aria-hidden />}
        {skipped ? "برگردان" : "این را بلدم"}
      </button>
      {error ? <p className="text-[10px] text-error">{error}</p> : null}
    </div>
  );
}
