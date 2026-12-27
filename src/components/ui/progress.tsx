import { cn } from "@/lib/utils";

export function Progress({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  return (
    <div
      role="progressbar"
      aria-label={label ?? "پیشرفت"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-elevated", className)}
    >
      <div
        className="h-full rounded-full bg-[linear-gradient(90deg,hsl(var(--primary)),hsl(var(--secondary-accent)))] transition-[width] duration-300"
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}
