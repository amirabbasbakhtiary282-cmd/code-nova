import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

export function GlassCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "liquid-glass rounded-[1.75rem] p-5 shadow-[var(--shadow-depth)]",
        className,
      )}
      {...props}
    />
  );
}
