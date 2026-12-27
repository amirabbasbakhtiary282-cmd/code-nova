import { NextResponse } from "next/server";
import { getAdminAccess } from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";

export const dynamic = "force-dynamic";

/**
 * Admin-only statistics API. Authorization is decided entirely server-side:
 * the session cookie identifies the user and the roles are read from the
 * database. Guests get 401 and authenticated non-admins get 403 — JSON, never
 * an HTML login redirect (that is why /api/admin is intentionally excluded
 * from the edge proxy's redirect list).
 */
export async function GET() {
  const access = await getAdminAccess();

  if (access.status === "unauthenticated") {
    return NextResponse.json(
      { ok: false, error: "unauthenticated", message: "برای دسترسی به این API باید وارد شوید." },
      { status: 401 },
    );
  }

  if (access.status === "forbidden") {
    return NextResponse.json(
      { ok: false, error: "forbidden", message: "این حساب مجوز مدیریت ندارد.", roles: access.roles },
      { status: 403 },
    );
  }

  try {
    const stats = await getRepositories().admin.getOverviewStats();
    return NextResponse.json({ ok: true, stats });
  } catch (error) {
    // No partial/fake payload on failure.
    console.error("[admin-api] overview failed", error);
    return NextResponse.json(
      { ok: false, error: "internal_error", message: "دریافت آمار ناموفق بود." },
      { status: 500 },
    );
  }
}
