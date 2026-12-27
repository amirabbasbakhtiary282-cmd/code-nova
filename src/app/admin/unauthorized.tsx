import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button-link";

/**
 * Segment-level 401 boundary for /admin: rendered when the layout calls
 * `unauthorized()`. In normal browsing the edge proxy already redirects guests
 * to /login?callbackUrl=...; this covers the case where the session disappears
 * between the proxy check and the server render.
 */
export default function AdminUnauthorized() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <Card className="p-6 sm:p-8">
        <h1 className="text-xl font-extrabold text-foreground">ابتدا وارد شوید</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          برای دسترسی به پنل مدیریت باید با حساب مدیر وارد شوید.
        </p>
        <Alert variant="warning" className="mt-4">
          کد وضعیت: ۴۰۱ — نشست معتبر پیدا نشد.
        </Alert>
        <div className="mt-5">
          <ButtonLink href="/login?callbackUrl=%2Fadmin" variant="primary" size="sm">
            ورود به حساب
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
