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
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "اعلان‌ها — کدنوا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type NotificationFilter = "all" | "unread" | "read";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filterRaw = typeof params.filter === "string" ? params.filter : "all";
  const filter: NotificationFilter = filterRaw === "unread" || filterRaw === "read" ? filterRaw : "all";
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
  const readCount = notifications.length - unreadCount;
  const items: NotificationListItem[] = notifications.map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    href: item.href,
    actorName: item.actorName,
    read: Boolean(item.readAt),
    createdAtIso: new Date(item.createdAt).toISOString(),
  }));
  const visibleItems = items.filter((item) =>
    filter === "all" ? true : filter === "unread" ? !item.read : item.read,
  );
  const filterOptions: Array<{ key: NotificationFilter; label: string; count: number }> = [
    { key: "all", label: "همه", count: items.length },
    { key: "unread", label: "خوانده‌نشده", count: unreadCount },
    { key: "read", label: "خوانده‌شده", count: readCount },
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="کدنوا"
        title="اعلان‌ها"
        description="تازه‌ترین رویدادهای مربوط به شما: پسند، کامنت، دنبال‌کننده و وضعیت مقاله‌ها."
        actions={<MarkAllReadButton unreadCount={unreadCount} />}
      />

      {items.length === 0 ? (
        <div className="surface-card surface-card--soft flex flex-col items-center gap-3 border-dashed p-10 text-center">
          <BellOff className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm leading-7 text-muted-foreground">
            هنوز اعلانی ندارید. با انتشار مقاله یا تعامل در وبلاگ نووا، اعلان‌ها اینجا ظاهر می‌شوند.
          </p>
          <Link href="/blog" className="liquid-action liquid-action--primary text-sm">رفتن به وبلاگ نووا</Link>
        </div>
      ) : (
        <>
          <nav aria-label="فیلتر وضعیت اعلان‌ها" className="flex flex-wrap gap-2">
            {filterOptions.map((option) => (
              <Link
                key={option.key}
                href={`/notifications?filter=${option.key}`}
                aria-current={filter === option.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors",
                  filter === option.key
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-surface/80 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {option.label}
                <span className="rounded-full bg-surface-elevated px-1.5 py-0.5 text-[10px] tabular-nums" dir="ltr">
                  {option.count.toLocaleString("fa-IR")}
                </span>
              </Link>
            ))}
          </nav>

          {visibleItems.length === 0 ? (
            <div className="surface-card surface-card--soft border-dashed p-8 text-center text-sm leading-7 text-muted-foreground" role="status">
              در این دسته اعلانی نیست؛ «همه» را انتخاب کن تا فهرست کامل را ببینی.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {visibleItems.map((notification) => (
                <NotificationItem key={notification.id} notification={notification} />
              ))}
            </ul>
          )}
        </>
      )}

      <NotificationPreferences preferences={preferences} pushStatus={pushStatus} />

      <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
        <Bell className="h-4 w-4" aria-hidden /> اعلان‌ها فقط برای حساب شما نمایش داده می‌شوند؛ ۵۰ مورد آخر نگهداری می‌شود.
      </p>
    </main>
  );
}
