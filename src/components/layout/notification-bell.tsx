"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";

/**
 * Unread-notification badge for the header. Fetches the tiny unread-count
 * endpoint on mount, on route change and when the tab regains focus; the
 * badge hides entirely for guests or on any error. The count is not
 * sensitive and is cache-free.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/notifications/unread-count", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return null;
          const data: unknown = await response.json();
          const count = (data as { unread?: unknown })?.unread;
          return typeof count === "number" && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : null;
        })
        .then((count) => {
          if (!cancelled) setUnread(count);
        })
        .catch(() => {
          if (!cancelled) setUnread(null);
        });
    };
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [pathname]);

  return (
    <Link
      href="/notifications"
      aria-label={unread ? `اعلان‌ها — ${unread} خوانده‌نشده` : "اعلان‌ها"}
      className="icon-button relative"
    >
      <Bell className="h-5 w-5" aria-hidden />
      {unread && unread > 0 ? (
        <span
          aria-hidden
          className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold leading-none text-white tabular-nums"
        >
          {unread > 99 ? "99+" : unread.toLocaleString("fa-IR")}
        </span>
      ) : null}
    </Link>
  );
}
