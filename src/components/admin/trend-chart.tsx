import { Card } from "@/components/ui/card";

export interface TrendPoint {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  count: number;
}

/**
 * Server-rendered 14-day bar chart. Bars are real counts; the tallest bar is
 * scaled to the available height. Missing weeks are zero-days, never invented.
 */
export function TrendChart({ title, points, hint }: { title: string; points: TrendPoint[]; hint?: string }) {
  const max = points.reduce((acc, point) => Math.max(acc, point.count), 0);
  const total = points.reduce((acc, point) => acc + point.count, 0);
  const dayLabel = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString("fa-IR", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        <span className="text-xs tabular-nums text-muted-foreground" dir="ltr">
          مجموع: {total.toLocaleString("fa-IR")}
        </span>
      </div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
      {total === 0 ? (
        <p className="mt-6 rounded-[1.35rem] border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
          در این بازهٔ زمانی داده‌ای ثبت نشده است.
        </p>
      ) : (
        <>
          <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label={`${title} در ۱۴ روز اخیر`}>
            {points.map((point) => (
              <div
                key={point.day}
                title={`${dayLabel(point.day)}: ${point.count.toLocaleString("fa-IR")}`}
                className="flex-1 rounded-t-sm bg-primary/70 transition-colors hover:bg-primary"
                style={{ height: `${max === 0 ? 0 : Math.max(2, (point.count / max) * 100)}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
            <span>{dayLabel(points[0]?.day ?? "")}</span>
            <span>{dayLabel(points[points.length - 1]?.day ?? "")}</span>
          </div>
        </>
      )}
    </Card>
  );
}
