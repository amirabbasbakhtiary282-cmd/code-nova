"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Heart, MessageCircle, Megaphone, Shield, UserPlus } from "lucide-react";
import { markNotificationReadAction } from "./actions";
import { cn } from "@/lib/utils";

export interface NotificationListItem {
  id: string;
  kind: string;
  title: string;
  href: string | null;
  actorName: string | null;
  read: boolean;
  createdAtIso: string;
}

function NotificationKindIcon({ kind, className }: { kind: string; className?: string }) {
  switch (kind) {
    case "blog.post.liked":
      return <Heart className={className} />;
    case "blog.comment":
    case "blog.comment.reply":
      return <MessageCircle className={className} />;
    case "blog.follow":
      return <UserPlus className={className} />;
    case "blog.post.published":
    case "blog.post.rejected":
      return <CheckCircle2 className={className} />;
    default:
      return kind.startsWith("security") ? <Shield className={className} /> : <Megaphone className={className} />;
  }
}

export function NotificationItem({ notification }: { notification: NotificationListItem }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const unread = !notification.read;

  const markRead = () => {
    if (!unread) return;
    startTransition(async () => {
      await markNotificationReadAction([notification.id]);
      router.refresh();
    });
  };

  const body = (
    <div
      className={cn(
        "flex items-start gap-3 rounded-[1.5rem] border p-4 transition-colors",
        unread ? "border-primary/30 bg-primary/5" : "border-border bg-surface",
        notification.href && "hover:border-primary/40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 rounded-[1.35rem] p-2",
          unread ? "bg-primary/15 text-primary" : "bg-surface-elevated text-muted-foreground",
        )}
      >
        <NotificationKindIcon kind={notification.kind} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-7 text-foreground">{notification.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          {notification.actorName ? <span>از: {notification.actorName}</span> : null}
          <time dateTime={notification.createdAtIso}>
            {new Date(notification.createdAtIso).toLocaleDateString("fa-IR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
          </time>
          {unread ? <span className="font-bold text-primary">خوانده‌نشده</span> : null}
        </span>
      </span>
      {unread ? <span aria-hidden className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" /> : null}
    </div>
  );

  return (
    <li>
      {notification.href ? (
        <Link href={notification.href} onClick={markRead} aria-label={`${notification.title} — باز کردن`}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={markRead} className="block w-full text-start">
          {body}
        </button>
      )}
    </li>
  );
}
