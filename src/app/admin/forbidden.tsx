import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

/**
 * Segment-level 403 boundary for /admin: rendered when the layout calls
 * `forbidden()`. The response status is 403 (not 200), and the message is in
 * the app's design system / RTL. No role is read here — the decision was made
 * server-side in the layout.
 */
export default function AdminForbidden() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <Card className="p-6 sm:p-8">
        <h1 className="text-xl font-extrabold text-foreground">دسترسی محدود</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          این بخش فقط برای مدیران است. حساب شما مجوز مدیریت ندارد.
        </p>
        <Alert variant="error" className="mt-4">
          کد وضعیت: ۴۰۳ — شناسایی شدید، اما نقش <code dir="ltr">admin</code> ندارید. دسترسی‌های
          فعلی تغییر نکرد.
        </Alert>
      </Card>
    </div>
  );
}
