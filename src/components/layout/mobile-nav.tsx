"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { slideInRight } from "@/lib/motion";

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
  items: Array<{ href: string; label: string }>;
  isAuthenticated: boolean;
  userName: string | null;
  onSignOut: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MobileNav({ open, onClose, items, isAuthenticated, userName, onSignOut }: MobileNavProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    // Move focus into the panel so keyboard/screen-reader users land in the
    // menu instead of behind it, and restore focus on close.
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    // Lock background scroll while the drawer is open (short landscape
    // viewports keep the page from scrolling behind the overlay).
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      // Simple focus trap: keep Tab cycling inside the drawer.
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    // The drawer is CSS-hidden at lg and up; crossing that breakpoint while
    // open (rotate/resize) must close it, otherwise the scroll lock below
    // would stick with no visible way to dismiss the drawer.
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const onBreakpointChange = (event: MediaQueryListEvent) => {
      if (event.matches) onClose();
    };
    desktopQuery.addEventListener("change", onBreakpointChange);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktopQuery.removeEventListener("change", onBreakpointChange);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="منوی ناوبری">
          <motion.button
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
            aria-label="بستن منو"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          <motion.aside
            ref={panelRef}
            className="absolute right-0 top-0 h-full w-[min(18rem,85vw)] overflow-y-auto border-l border-border bg-surface/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xl"
            variants={slideInRight}
            initial="hidden"
            animate="visible"
            exit="hidden"
          >
            <div className="mb-6 flex items-center justify-between">
              <span className="text-lg font-bold text-primary">کدنوا</span>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-surface-elevated"
                aria-label="بستن"
              >
                ✕
              </button>
            </div>

            <nav className="space-y-2" aria-label="ناوبری موبایل">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="mt-6 grid gap-2">
              {isAuthenticated ? (
                <>
                  <p className="px-3 text-xs text-muted-foreground">وارد شده به عنوان {userName ?? "کاربر"}</p>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                  >
                    خروج
                  </Button>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={onClose} className="block">
                    <Button variant="ghost" className="w-full">ورود</Button>
                  </Link>
                  <Link href="/register" onClick={onClose} className="block">
                    <Button className="w-full">شروع رایگان</Button>
                  </Link>
                </>
              )}
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
