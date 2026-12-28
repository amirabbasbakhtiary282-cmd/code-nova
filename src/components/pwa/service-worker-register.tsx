"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (push + offline) for every visitor.
 * Production-only: in dev, an SW would serve stale bundles and fight HMR.
 * Registration failures are silent — the site works fully without an SW.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
