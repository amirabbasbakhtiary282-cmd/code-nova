import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { isNovaVerseEnabled } from "@/features/novaverse/config";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import { NovaVerseNav } from "@/components/novaverse/novaverse-nav";
import "./novaverse.css";

export const metadata: Metadata = {
  title: "نواورس | CodeNova",
  description: "دنیای پیشرفت یادگیری: مأموریت، مهارت، باس، لیگ و کوله‌پشتی.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * NovaVerse shell.
 *
 * Gating is layered: the feature flag decides whether the world exists at all
 * (404, not a broken page), the edge proxy already required a session, and this
 * layout re-checks the account server-side so a disabled account can never read
 * member data even with a valid JWT.
 */
export default async function NovaVerseLayout({ children }: { children: React.ReactNode }) {
  if (!isNovaVerseEnabled()) notFound();

  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/novaverse");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }

  return (
    <div className="novaverse page-container pb-16 pt-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary" aria-hidden>
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div>
            <p className="eyebrow">NovaVerse</p>
            <p className="text-lg font-extrabold text-foreground">دنیای پیشرفت تو</p>
          </div>
        </div>
        <Link href="/dashboard" className="text-xs font-semibold text-muted-foreground hover:text-foreground">
          بازگشت به داشبورد ←
        </Link>
      </header>
      <NovaVerseNav />
      {children}
    </div>
  );
}
