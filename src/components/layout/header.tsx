"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";

const baseNavItems = [
  { href: "/", label: "خانه" },
  { href: "/courses", label: "دوره‌ها" },
  { href: "/lab", label: "آزمایشگاه" },
  { href: "/exercises", label: "تمرین‌ها" },
  { href: "/blog", label: "وبلاگ" },
  { href: "/nova", label: "Nova AI" },
  { href: "/portfolio", label: "Portfolio" },
];

export function Header({
  canAccessAdmin = false,
  novaVerseEnabled = false,
}: {
  canAccessAdmin?: boolean;
  novaVerseEnabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isAuthenticated = status === "authenticated" && Boolean(session?.user);
  const closeMenu = useCallback(() => setOpen(false), []);

  // canAccessAdmin is a server-rendered layout prop. A soft navigation
  // (e.g. right after the login server action redirects) reuses the layout
  // rendered for the previous page, so the prop can be stale-false while
  // the server would now allow the panel. Refresh once per signed-in user
  // when the session appears but the prop is still false; the ref guard
  // prevents refresh loops for ordinary users (prop correctly stays false).
  const router = useRouter();
  const refreshedForUserRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = session?.user?.id;
    if (
      status === "authenticated" &&
      userId &&
      !canAccessAdmin &&
      refreshedForUserRef.current !== userId
    ) {
      refreshedForUserRef.current = userId;
      router.refresh();
    }
  }, [status, session?.user?.id, canAccessAdmin, router]);

  // «پنل مدیریت» (→ /admin) appears only when the server decided this
  // session may administer (fresh DB roles). It is part of navItems, so
  // desktop and mobile stay in sync,
  // and it vanishes on the full reload that follows sign-out.
  const navItems = useMemo(
    () => (isAuthenticated
      ? [
          ...baseNavItems,
          { href: "/path", label: "مسیر یادگیری" },
          { href: "/projects", label: "پروژه‌ها" },
          { href: "/certificates", label: "گواهی‌نامه‌ها" },
          ...(novaVerseEnabled ? [{ href: "/novaverse", label: "نواورس" }] : []),
          { href: "/dashboard", label: "داشبورد" },
          ...(canAccessAdmin ? [{ href: "/admin", label: "پنل مدیریت" }] : []),
          { href: "/profile", label: "پروفایل" },
        ]
      : baseNavItems),
    [isAuthenticated, canAccessAdmin, novaVerseEnabled],
  );

  const handleSignOut = () => {
    void signOut({ callbackUrl: "/" });
  };

  const isActive = (href: string) => href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="app-header">
      <div className="header-inner">
        <Brand />

        <nav aria-label="ناوبری اصلی" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              data-active={isActive(item.href)}
              className="nav-link"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/search" aria-label="جست‌وجو" className="icon-button">
            <Search className="h-5 w-5" aria-hidden />
          </Link>
          <ThemeToggle />
          {isAuthenticated ? (
            <>
              <NotificationBell />
              <span className="hidden max-w-36 truncate text-xs text-muted-foreground xl:inline" title={session?.user?.email ?? undefined}>
                {session?.user?.name || session?.user?.email}
              </span>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>خروج</Button>
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm">ورود</ButtonLink>
              <ButtonLink href="/register" size="sm">شروع رایگان</ButtonLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <Link href="/search" aria-label="جست‌وجو" className="icon-button">
            <Search className="h-5 w-5" aria-hidden />
          </Link>
          {isAuthenticated ? <NotificationBell /> : null}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="باز کردن منو"
            aria-haspopup="dialog"
            className="icon-button"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <MobileNav
          open={open}
          onClose={closeMenu}
          items={navItems}
          isAuthenticated={isAuthenticated}
          userName={session?.user?.name ?? null}
          onSignOut={handleSignOut}
        />
      </div>
    </header>
  );
}
