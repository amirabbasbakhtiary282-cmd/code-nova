"use client";

import { useEffect, useState } from "react";
import { Check, Link2, ListTree, Share2 } from "lucide-react";
import type { TocEntry } from "@/content/blog-articles/types";
import { cn } from "@/lib/utils";

/**
 * Slim reading-progress bar pinned to the top of the viewport. Width is
 * scroll-linked (not a timed animation), so it stays truthful under
 * prefers-reduced-motion as well.
 */
export function ReadingProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const el = document.documentElement;
      const scrollable = el.scrollHeight - el.clientHeight;
      setProgress(scrollable > 0 ? Math.min(1, Math.max(0, el.scrollTop / scrollable)) : 0);
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="fixed inset-x-0 top-0 z-50 h-1 origin-right bg-primary"
      style={{ transform: `scaleX(${progress})` }}
    />
  );
}

/** Sticky table of contents with scroll-spy (desktop rail). */
export function TableOfContents({ entries }: { entries: TocEntry[] }) {
  const [activeId, setActiveId] = useState<string | null>(entries[0]?.id ?? null);

  useEffect(() => {
    if (entries.length === 0) return;
    const headings = entries
      .map((entry) => document.getElementById(entry.id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          if (record.isIntersecting) setActiveId(record.target.id);
        }
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const heading of headings) observer.observe(heading);
    return () => observer.disconnect();
  }, [entries]);

  if (entries.length === 0) return null;
  return (
    <nav aria-label="فهرست مطالب مقاله" className="sticky top-24">
      <p className="flex items-center gap-2 text-sm font-extrabold text-foreground">
        <ListTree className="h-4 w-4 text-primary" aria-hidden /> در این مقاله
      </p>
      <ul className="mt-3 space-y-1 border-s border-border ps-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              aria-current={activeId === entry.id ? "true" : undefined}
              className={cn(
                "block rounded-[1.1rem] px-2 py-1.5 text-[13px] leading-6 transition-colors",
                entry.level === 3 && "ps-5",
                activeId === entry.id
                  ? "bg-primary/10 font-bold text-primary"
                  : "text-muted-foreground hover:bg-surface hover:text-foreground",
              )}
            >
              {entry.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Copy-link + native share actions for article pages. */
export function ShareButtons({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be unavailable (permissions); fall back to a prompt-free hint.
      setCopied(false);
    }
  }

  async function nativeShare() {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title, url: window.location.href });
        return;
      } catch {
        // User dismissed the share sheet — nothing to do.
        return;
      }
    }
    await copyLink();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copyLink}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-[1.35rem] border border-border bg-surface px-3 text-xs font-semibold text-foreground transition hover:border-primary/40"
      >
        {copied ? <Check className="h-4 w-4 text-primary" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
        {copied ? "لینک کپی شد" : "کپی لینک مقاله"}
      </button>
      <button
        type="button"
        onClick={nativeShare}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-[1.35rem] border border-border bg-surface px-3 text-xs font-semibold text-foreground transition hover:border-primary/40"
      >
        <Share2 className="h-4 w-4" aria-hidden /> اشتراک‌گذاری
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "لینک مقاله کپی شد" : ""}
      </span>
    </div>
  );
}
