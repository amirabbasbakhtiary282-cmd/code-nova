import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * One dashboard metric. `hint` is for a real qualifier (e.g. "در ۷ روز گذشته")
 * so numbers are never presented without their definition.
 */
export function AdminStatCard({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight text-foreground" dir="ltr">
        {value.toLocaleString("fa-IR")}
      </p>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}

/** Small label/value row used inside "education" and "engagement" cards. */
export function AdminStatRow({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-border/60 py-2.5 last:border-0 last:pb-0">
      <span className="text-sm text-muted-foreground">
        {label}
        {hint ? <span className="text-[11px]"> — {hint}</span> : null}
      </span>
      <span className="font-bold tabular-nums text-foreground" dir="ltr">
        {value.toLocaleString("fa-IR")}
      </span>
    </li>
  );
}

export function AdminCard({ title, description, children, className }: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("liquid-card p-5", className)}>
      <h2 className="text-base font-bold text-foreground">{title}</h2>
      {description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      <div className="mt-4">{children}</div>
    </Card>
  );
}
