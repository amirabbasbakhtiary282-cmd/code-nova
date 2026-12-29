"use client";

import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleLikeAction } from "@/app/blog/actions";
import { cn } from "@/lib/utils";

export function LikeButton({
  postId,
  slug,
  initialLiked,
  initialCount,
  disabled = false,
}: {
  postId: string;
  slug: string;
  initialLiked: boolean;
  initialCount: number;
  disabled?: boolean;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const onClick = () => {
    startTransition(async () => {
      const result = await toggleLikeAction(postId, slug);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setLiked(Boolean(result.active));
      if (typeof result.count === "number") setCount(result.count);
      setMessage(null);
    });
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || pending}
        aria-pressed={liked}
        aria-label={liked ? "برداشتن پسند" : "پسندیدن مقاله"}
        className={cn(
          "inline-flex min-h-11 items-center gap-2 rounded-[1.35rem] border px-4 text-sm font-semibold transition-colors",
          liked ? "border-error/40 bg-error/10 text-error" : "border-border bg-surface text-muted-foreground hover:border-error/30 hover:text-error",
          (disabled || pending) && "opacity-60",
        )}
      >
        <Heart className={cn("h-4 w-4", liked && "fill-current")} aria-hidden />
        <span className="tabular-nums">{count.toLocaleString("fa-IR")}</span>
      </button>
      {message ? <span role="alert" className="text-[11px] text-error">{message}</span> : null}
    </span>
  );
}
