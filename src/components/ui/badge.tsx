import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

type Variant = "success" | "warning" | "error" | "info" | "neutral" | "primary";

const styles: Record<Variant, string> = {
  success: "border-success/25 bg-success/10 text-success",
  warning: "border-warning/25 bg-warning/10 text-warning",
  error: "border-error/25 bg-error/10 text-error",
  info: "border-info/25 bg-info/10 text-info",
  neutral: "border-border bg-surface-elevated text-muted-foreground",
  primary: "border-primary/25 bg-primary/10 text-primary",
};

export function Badge({
  variant = "neutral",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-relaxed",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
