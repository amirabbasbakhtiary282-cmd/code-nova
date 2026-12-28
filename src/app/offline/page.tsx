import Link from "next/link";
import { WifiOff } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "آفلاین هستی",
  description: "اتصال اینترنت قطع شده است؛ صفحات عمومی قبلاً بازدیدشده همچنان در دسترس‌اند.",
  robots: { index: false, follow: false },
};

/**
 * Offline fallback served by the service worker when a navigation fails and
 * no cached copy exists. Static by design (precached at SW install) so it
 * never depends on the network or the database.
 */
export default function OfflinePage() {
  return (
    <main className="page-container page-container--narrow">
      <Card className="mt-10 text-center">
        <WifiOff className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <CardTitle className="mt-3 justify-center">الان آفلاین هستی</CardTitle>
        <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-muted-foreground">
          اتصال اینترنت در دسترس نیست. محتوای درس‌ها برای حفظ حریم خصوصی روی دستگاه ذخیره نمی‌شود و
          برای خواندنشان اتصال لازم است؛ اما پیشرفتت روی همین دستگاه ذخیره می‌شود و به‌محض بازگشت
          اتصال، به‌صورت خودکار با حساب کاربری‌ات همگام خواهد شد.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <ButtonLink href="/">بازگشت به خانه</ButtonLink>
          <ButtonLink href="/courses" variant="outline">
            دوره‌ها
          </ButtonLink>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          نکته: دارایی‌های ثابت برنامه (فونت‌ها و تصاویر) روی دستگاه کش می‌شوند تا در مراجعات بعدی
          سریع‌تر بارگذاری شوند.{" "}
          <Link href="/dashboard" className="text-primary hover:underline">
            داشبورد من
          </Link>
        </p>
      </Card>
    </main>
  );
}
