import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, BellOff } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { listOwnNotifications } from "@/server/services/blog";
import { getOwnNotificationPreferences, getPushStatus } from "@/server/services/notifications";
import { PageIntro } from "@/components/layout/page-intro";
import { MarkAllReadButton } from "@/components/blog/mark-all-read";
import { NotificationItem, type NotificationListItem } from "./notification-item";
import { NotificationPreferences } from "./notification-preferences";

export const metadata: Metadata = {
  title: "اعلان‌ها — کدنوا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/notifications");
  }
  if (access.status === "disabled") {
    redirect("/dashboard");
  }

  const [notifications, preferences, pushStatus] = await Promise.all([
    listOwnNotifications(50),
    getOwnNotificationPreferences(),
    getPushStatus(),
  ]);
  const unreadCount = notifications.filter((item) => !item.readAt).length;
  const items: NotificationListItem[] = notifications.map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    href: item.href,
    actorName: item.actorName,
    read: Boolean(item.readAt),
    createdAtIso: new Date(item.createdAt).toISOString(),
  }));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="کدنوا"
        title="اعلان‌ها"
        description="تازه‌ترین رویدادهای مربوط به شما: پسند، کامنت، دنبال‌کننده و وضعیت مقاله‌ها."
        actions={<MarkAllReadButton unreadCount={unreadCount} />}
      />

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <BellOff className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm leading-7 text-muted-foreground">
            هنوز اعلانی ندارید. با انتشار مقاله یا تعامل در وبلاگ نووا، اعلان‌ها اینجا ظاهر می‌شوند.
          </p>
          <Link href="/blog" className="text-sm font-semibold text-primary hover:underline">رفتن به وبلاگ نووا</Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} />
          ))}
        </ul>
      )}

      <NotificationPreferences preferences={preferences} pushStatus={pushStatus} />

      <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
        <Bell className="h-4 w-4" aria-hidden /> اعلان‌ها فقط برای حساب شما نمایش داده می‌شوند؛ ۵۰ مورد آخر نگهداری می‌شود.
      </p>
    </main>
  );
}
