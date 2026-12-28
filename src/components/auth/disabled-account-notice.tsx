import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button-link";
import { PageIntro } from "@/components/layout/page-intro";

/**
 * Shown when an authenticated session maps to an account that an administrator
 * has disabled. Deliberately not a redirect: the session is still valid, so a
 * redirect would bounce between /dashboard and /login forever. The account can
 * sign out here; re-enabling is an admin action.
 */
export function DisabledAccountNotice() {
  return (
    <main className="page-container page-container--narrow">
      <PageIntro
        eyebrow="دسترسی محدود"
        title="حساب شما غیرفعال شده است"
        description="دسترسی شما به امکانات کدنوا تا زمانی که حساب دوباره فعال شود محدود است."
      />
      <Alert variant="warning" role="alert">
        این حساب توسط مدیر غیرفعال شده است. اگر فکر می‌کنید این اشتباه است، با پشتیبانی تماس بگیرید یا از این دستگاه خارج شوید.
      </Alert>
      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href="/api/auth/signout" variant="primary">
          خروج از حساب
        </ButtonLink>
        <ButtonLink href="/" variant="outline">
          بازگشت به خانه
        </ButtonLink>
      </div>
    </main>
  );
}
