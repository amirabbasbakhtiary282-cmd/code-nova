import type { Metadata } from "next";
import type { ReactNode } from "react";
import { forbidden, redirect, unauthorized } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminActionFeedback } from "@/components/admin/action-feedback";
import { permissionsForRoles } from "@/server/authz/permissions";
import { getAdminAccess } from "@/server/authz/session";

export const metadata: Metadata = {
  title: "پنل مدیریت — کدنوا",
  description: "داشبورد مدیریت کدنوا (دسترسی محدود به مدیران).",
  robots: { index: false, follow: false },
};

/**
 * Server-side authorization for the whole /admin subtree. Runs before any
 * child page renders, so even a route-level mistake cannot leak admin UI to
 * a non-admin.
 *
 * Deliberately NO role is taken from the client: `getAdminAccess()` reads the
 * verified session and then the `user_roles` table. Guests hit `unauthorized()`
 * (the proxy usually redirects them to /login first); authenticated non-admins
 * get Next's 403 response. Default deny.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const access = await getAdminAccess();

  // Delegates to the nearest forbidden/unauthorized boundary (admin/forbidden.tsx,
  // admin/unauthorized.tsx) so the response has the correct HTTP status (403 /
  // 401) AND the app's own RTL message. No role is ever taken from the client.
  if (access.status === "unauthenticated") {
    unauthorized();
  }
  if (access.status === "forbidden") {
    // Forced first-login password change (provisioned Super Admin): send the
    // account to change the initial password instead of the 403 page. The
    // edge proxy normally redirects earlier; this is the server-side backstop
    // based on the fresh DB flag inside getAdminAccess().
    if (access.mustChangePassword) {
      redirect("/change-password");
    }
    forbidden();
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">پنل مدیریت</p>
          <h1 className="mt-1 text-lg font-extrabold text-foreground sm:text-xl">کدنوا</h1>
        </div>
        <p className="text-xs text-muted-foreground">
          وارد‌شده به‌عنوان <span className="font-semibold text-foreground">{access.name ?? access.email}</span>
          <span className="mx-1.5 text-border" aria-hidden>•</span>
          نقش: <code dir="ltr">{access.roles.join(", ") || "—"}</code>
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="ناوبری پنل مدیریت" className="min-w-0">
          <div className="liquid-card rounded-[1.75rem] p-2.5 lg:sticky lg:top-6">
            <AdminNav granted={[...permissionsForRoles(access.roles)]} />
          </div>
        </aside>
        <main className="min-w-0">
          {/* Admin action outcomes live above the page: a transition revalidates
              the page and replaces the button that reported it. */}
          <AdminActionFeedback />
          {children}
        </main>
      </div>
    </div>
  );
}
