"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { slideInRight } from "@/lib/motion";
import { Brand } from "./brand";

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
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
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

  const pathname = usePathname();

  return (
    <AnimatePresence>
      {open ? (
        <div className="mobile-drawer lg:hidden" role="dialog" aria-modal="true" aria-label="منوی ناوبری">
          <motion.button
            type="button"
            className="mobile-drawer__scrim"
            onClick={onClose}
            aria-label="بستن منو"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          />
          <motion.aside
            ref={panelRef}
            className="mobile-drawer__panel"
            variants={slideInRight}
            initial="hidden"
            animate="visible"
            exit="hidden"
          >
            <div className="mb-6 flex items-center justify-between">
              <Brand compact />
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="icon-button"
                aria-label="بستن"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <nav className="space-y-1" aria-label="ناوبری موبایل">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  data-active={pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href))}
                  className="mobile-drawer__link"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="mt-6 grid gap-2 border-t border-border pt-5">
              {isAuthenticated ? (
                <>
                  <p className="px-3 text-xs leading-relaxed text-muted-foreground">وارد شده به عنوان {userName ?? "کاربر"}</p>
                  <Button variant="outline" className="w-full" onClick={() => { onClose(); onSignOut(); }}>خروج</Button>
                </>
              ) : (
                <>
                  <ButtonLink href="/login" onClick={onClose} variant="ghost" className="w-full">ورود</ButtonLink>
                  <ButtonLink href="/register" onClick={onClose} className="w-full">شروع رایگان</ButtonLink>
                </>
              )}
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
