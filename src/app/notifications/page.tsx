import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, BellOff, Heart, MessageCircle, UserPlus, Megaphone, CheckCircle2, Shield } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { listOwnNotifications } from "@/server/services/blog";
import { PageIntro } from "@/components/layout/page-intro";
import { MarkAllReadButton } from "@/components/blog/mark-all-read";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "اعلان‌ها — کدنوا",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function iconFor(kind: string) {
  switch (kind) {
    case "blog.post.liked":
      return Heart;
    case "blog.comment":
    case "blog.comment.reply":
      return MessageCircle;
    case "blog.follow":
      return UserPlus;
    case "blog.post.published":
    case "blog.post.rejected":
      return CheckCircle2;
    default:
      return kind.startsWith("security") ? Shield : Megaphone;
  }
}

export default async function NotificationsPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/notifications");
  }
  if (access.status === "disabled") {
    redirect("/dashboard");
  }

  const notifications = await listOwnNotifications(50);
  const unreadCount = notifications.filter((item) => !item.readAt).length;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="کدنوا"
        title="اعلان‌ها"
        description="تازه‌ترین رویدادهای مربوط به شما: پسند، کامنت، دنبال‌کننده و وضعیت مقاله‌ها."
        actions={<MarkAllReadButton unreadCount={unreadCount} />}
      />

      {notifications.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <BellOff className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm leading-7 text-muted-foreground">
            هنوز اعلانی ندارید. با انتشار مقاله یا تعامل در وبلاگ نووا، اعلان‌ها اینجا ظاهر می‌شوند.
          </p>
          <Link href="/blog" className="text-sm font-semibold text-primary hover:underline">رفتن به وبلاگ نووا</Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {notifications.map((notification) => {
            const Icon = iconFor(notification.kind);
            const unread = !notification.readAt;
            const content = (
              <div
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 transition-colors",
                  unread ? "border-primary/30 bg-primary/5" : "border-border bg-surface",
                  notification.href && "hover:border-primary/40",
                )}
              >
                <span aria-hidden className={cn("mt-0.5 rounded-xl p-2", unread ? "bg-primary/15 text-primary" : "bg-surface-elevated text-muted-foreground")}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-7 text-foreground">{notification.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    {notification.actorName ? <span>از: {notification.actorName}</span> : null}
                    <time>{new Date(notification.createdAt).toLocaleDateString("fa-IR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</time>
                    {unread ? <span className="font-bold text-primary">خوانده‌نشده</span> : null}
                  </span>
                </span>
                {unread ? <span aria-hidden className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" /> : null}
              </div>
            );
            return (
              <li key={notification.id}>
                {notification.href ? <Link href={notification.href}>{content}</Link> : content}
              </li>
            );
          })}
        </ul>
      )}

      <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
        <Bell className="h-4 w-4" aria-hidden /> اعلان‌ها فقط برای حساب شما نمایش داده می‌شوند؛ ۵۰ مورد آخر نگهداری می‌شود.
      </p>
    </main>
  );
}
