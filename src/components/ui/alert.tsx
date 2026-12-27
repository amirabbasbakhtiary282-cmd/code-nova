import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

type Variant = "success" | "warning" | "error" | "info";

const styles: Record<Variant, string> = {
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-warning",
  error: "border-error/40 bg-error/10 text-error",
  info: "border-info/40 bg-info/10 text-info",
};

export function Alert({
  variant = "info",
  className,
  role,
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: Variant }) {
  // Only errors interrupt (role="alert"); successes announce politely, and
  // static informational/warning notes stay silent instead of being read
  // aloud on every page render. Callers may override via `role`.
  const liveRole = role ?? (variant === "error" ? "alert" : variant === "success" ? "status" : undefined);
  return <div role={liveRole} className={cn("rounded-xl border p-3 text-sm", styles[variant], className)} {...props} />;
}
