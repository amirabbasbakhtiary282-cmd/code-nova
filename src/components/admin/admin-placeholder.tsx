import { Lock, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";

/**
 * Transparent placeholder for modules that are deliberately NOT built yet.
 * It states the module name, what phase-1 deliberately omits, and where the
 * roadmap item lives — so an unfinished area is never mistaken for a real
 * feature, and no fabricated data is shown.
 */
export function AdminPlaceholder({
  title,
  description,
  nextStep,
}: {
  title: string;
  description: string;
  nextStep?: string;
}) {
  return (
    <Card className="p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface">
          <Lock className="h-5 w-5 text-muted-foreground" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-foreground">{title}</h1>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
      </div>
      <Alert variant="warning" className="mt-4">
        <div className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            این بخش در مرحله اول پنل مدیریت پیاده‌سازی نشده است. فعلاً فقط ناوبری ماژولار و دسترسی
            امن سمت سرور فعال است؛ هیچ داده‌ای نمایش داده نمی‌شود و هیچ اقدامی انجام نمی‌گیرد.
          </p>
        </div>
      </Alert>
      {nextStep ? (
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          <span className="font-semibold text-foreground">گام بعدی: </span>
          {nextStep}
        </p>
      ) : null}
      <div className="mt-5">
        <ButtonLink href="/admin" variant="outline" size="sm">
          بازگشت به داشبورد
        </ButtonLink>
      </div>
    </Card>
  );
}
