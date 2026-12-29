"use client";

import { useRouter } from "next/navigation";
import { Check, Loader2, Lock, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { postNovaVerse } from "./api";

/**
 * Generic server-verified claim button.
 *
 * It sends only the claim identity (quest key / item) — the server recomputes
 * whether the objective is really complete, whether it was already claimed and
 * how much to pay. The button never disables itself based on client trust
 * alone: it always waits for the server's answer.
 */
export function ClaimButton({
  endpoint,
  payload = {},
  label,
  successLabel = "دریافت شد",
  claimedLabel = "دریافت شده",
  claimed = false,
  disabled = false,
  locked = false,
  size = "sm",
  variant = "primary",
}: {
  endpoint: string;
  payload?: Record<string, unknown>;
  label: string;
  successLabel?: string;
  claimedLabel?: string;
  claimed?: boolean;
  disabled?: boolean;
  locked?: boolean;
  size?: "sm" | "md";
  variant?: "primary" | "outline" | "ghost";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(claimed);
  const [error, setError] = useState<string | null>(null);
  const [reward, setReward] = useState<{ xp: number; coins: number } | null>(null);

  if (done) {
    return (
      <Button size={size} variant="outline" disabled>
        <Check className="h-3.5 w-3.5" aria-hidden /> {claimedLabel}
      </Button>
    );
  }
  if (locked) {
    return (
      <Button size={size} variant="ghost" disabled>
        <Lock className="h-3.5 w-3.5" aria-hidden /> قفل
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size={size}
        variant={variant}
        disabled={disabled || pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const result = await postNovaVerse<{ awardedXp?: number; awardedCoins?: number }>(endpoint, payload);
          setPending(false);
          if (!result.ok) {
            setError(result.message);
            return;
          }
          setDone(true);
          setReward({ xp: Number(result.data.awardedXp ?? 0), coins: Number(result.data.awardedCoins ?? 0) });
          router.refresh();
        }}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Sparkles className="h-3.5 w-3.5" aria-hidden />}
        {label}
      </Button>
      {done && reward ? (
        <span className="text-[10px] font-semibold text-success" role="status" dir="ltr">
          +{reward.xp} XP / +{reward.coins} 🪙
        </span>
      ) : null}
      {error ? <span className="max-w-40 text-[10px] leading-4 text-error">{error}</span> : null}
      {!done && reward ? null : null}
    </div>
  );
}
