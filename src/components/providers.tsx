"use client";

// Client providers kept OUT of the root layout module itself (the layout is a
// server component); SessionProvider requires a client boundary.
import { SessionProvider, useSession } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { ProgressSync } from "@/features/progress/progress-sync";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";

/**
 * Server actions sign in during a client-side navigation, so the provider's
 * initial guest snapshot can otherwise survive the redirect to the dashboard.
 * Refresh once per completed navigation (not on every render) to synchronize
 * the header and all session-aware pages without a full-page reload.
 */
function SessionRefresher() {
  const pathname = usePathname();
  const { status, update } = useSession();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (previousPathname.current === pathname || status === "loading") return;
    previousPathname.current = pathname;
    void update().catch(() => {
      // The provider retains its last valid snapshot if a refresh fails.
    });
  }, [pathname, status, update]);

  return null;
}

/** Server-action auth redirects can preserve the form's mobile scroll offset. */
function AuthRedirectScrollReset() {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    const previous = previousPathname.current;
    previousPathname.current = pathname;
    if (previous === pathname || (previous !== "/login" && previous !== "/register")) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ServiceWorkerRegister />
      <SessionRefresher />
      <AuthRedirectScrollReset />
      {/* "user" = honor prefers-reduced-motion across all Framer Motion
          transforms/layout animations (CSS loops are handled in globals.css). */}
      <MotionConfig reducedMotion="user">
        {children}
        <ProgressSync />
      </MotionConfig>
    </SessionProvider>
  );
}
