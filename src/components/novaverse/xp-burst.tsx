"use client";

import { useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Small reward feedback: shows "+N XP" once when the server reports that this
 * page load projected new verified XP. It is purely informative — the number
 * came from the server, and reduced-motion users get a static badge.
 */
export function XpBurst({ xp, coins = 0 }: { xp: number; coins?: number }) {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (xp <= 0) return;
    const timer = window.setTimeout(() => setVisible(false), 2_600);
    return () => window.clearTimeout(timer);
  }, [xp]);

  if (xp <= 0 || !visible) return null;

  return (
    <span
      role="status"
      className={
        reducedMotion
          ? "inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-[11px] font-bold text-success"
          : "nv-xp-burst inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-[11px] font-bold text-success"
      }
    >
      <Sparkles className="h-3 w-3" aria-hidden />
      <span dir="ltr">+{xp} XP</span>
      {coins > 0 ? <span className="text-[10px] opacity-80" dir="ltr">+{coins} 🪙</span> : null}
    </span>
  );
}
