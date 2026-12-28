"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  LayoutDashboard,
  Library,
  Newspaper,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdminPermission } from "@/server/authz/permissions";

/**
 * Modular admin navigation. The list is data-driven so new modules (users,
 * courses, blog, …) are added by appending one entry — no layout changes.
 * Every entry names the permission it requires; entries the signed-in staff
 * member lacks are not rendered at all (the pages enforce the same check
 * server-side — this filtering only spares them dead links).
 * Active state follows the current path; on mobile the links scroll
 * horizontally instead of collapsing into a drawer (the admin shell is a
 * single column there, so a scrollable row is simpler and fully accessible).
 */
const NAV_ITEMS: Array<{ href: string; label: string; icon: LucideIcon; requires: AdminPermission }> = [
  { href: "/admin", label: "داشبورد", icon: LayoutDashboard, requires: "admin:stats:view" },
  { href: "/admin/users", label: "کاربران", icon: Users, requires: "admin:users:view" },
  { href: "/admin/courses", label: "دوره‌ها", icon: BookOpenCheck, requires: "admin:courses:view" },
  { href: "/admin/content", label: "محتوای آموزشی", icon: Library, requires: "admin:content:view" },
  { href: "/admin/blog", label: "Nova Blog", icon: Newspaper, requires: "admin:blog:view" },
  { href: "/admin/reports", label: "گزارش‌ها", icon: BarChart3, requires: "admin:reports:view" },
  { href: "/admin/security", label: "امنیت", icon: ShieldCheck, requires: "admin:security:view" },
  { href: "/admin/settings", label: "تنظیمات", icon: Settings, requires: "admin:settings:view" },
];

export function AdminNav({ granted }: { granted: readonly AdminPermission[] }) {
  const pathname = usePathname();
  const grantedSet = new Set(granted);
  const items = NAV_ITEMS.filter((item) => grantedSet.has(item.requires));

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <nav aria-label="ناوبری پنل مدیریت" className="min-w-0">
      <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href} className="shrink-0 lg:shrink">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-active={active}
                className={cn(
                  "flex min-h-11 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors",
                  active
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
