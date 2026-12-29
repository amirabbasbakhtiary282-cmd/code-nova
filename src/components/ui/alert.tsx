import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

type Variant = "success" | "warning" | "error" | "info";

const styles: Record<Variant, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  error: "border-error/30 bg-error/10 text-error",
  info: "border-info/30 bg-info/10 text-info",
};

export function Alert({
  variant = "info",
  className,
  role,
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: Variant }) {
  const liveRole = role ?? (variant === "error" ? "alert" : variant === "success" ? "status" : undefined);
  return <div role={liveRole} className={cn("rounded-[1.35rem] border p-4 text-sm leading-relaxed shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]", styles[variant], className)} {...props} />;
}
