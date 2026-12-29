"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/novaverse", label: "خانه" },
  { href: "/novaverse/world", label: "نقشه جهان" },
  { href: "/novaverse/quests", label: "مأموریت‌ها" },
  { href: "/novaverse/skills", label: "مهارت‌ها" },
  { href: "/novaverse/bosses", label: "باس‌ها" },
  { href: "/novaverse/achievements", label: "دستاوردها" },
  { href: "/novaverse/inventory", label: "کوله‌پشتی و فروشگاه" },
  { href: "/novaverse/leagues", label: "لیگ و دوستان" },
  { href: "/novaverse/seasons", label: "فصل" },
  { href: "/novaverse/profile", label: "پروفایل" },
];

export function NovaVerseNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="بخش‌های نواورس" className="nv-scroll-x -mx-1 mb-6 border-b border-border/70 pb-1">
      <ul className="flex min-w-max items-center gap-1 px-1">
        {SECTIONS.map((section) => {
          const active = section.href === "/novaverse" ? pathname === section.href : pathname.startsWith(section.href);
          return (
            <li key={section.href}>
              <Link
                href={section.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-full px-3.5 text-xs font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground",
                )}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
