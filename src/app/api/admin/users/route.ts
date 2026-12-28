import { NextResponse } from "next/server";
import { getAdminAccess } from "@/server/authz/session";
import { AdminInputError, listAdminUsers } from "@/server/services/admin-users";
import { RepositoryUnsupportedError } from "@/server/repositories";

export const dynamic = "force-dynamic";

/** Admin data must never be cached by a shared proxy or the browser. */
const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/admin/users?q=&role=&status=&from=&to=&page=
 *
 * status: all (default) | enabled | disabled — anything else is a 400.
 *
 * Read-only, admin-only list. Status codes: 401 guest, 403 authenticated
 * non-admin, 400 invalid filter, 200 page of users. Mutations are NOT exposed
 * as REST endpoints; they go through the Server Actions in
 * src/app/admin/(panel)/users/actions.ts, which share the same policy.
 */
export async function GET(request: Request) {
  const access = await getAdminAccess();

  if (access.status === "unauthenticated") {
    return NextResponse.json(
      { ok: false, error: "unauthenticated", message: "برای دسترسی به این API باید وارد شوید." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (access.status === "forbidden") {
    return NextResponse.json(
      { ok: false, error: "forbidden", message: "این حساب مجوز مدیریت ندارد." },
      { status: 403, headers: NO_STORE },
    );
  }

  const url = new URL(request.url);
  const params: Record<string, string> = {};
  for (const key of ["q", "role", "from", "to", "sort", "page", "status"] as const) {
    const value = url.searchParams.get(key);
    if (value !== null) params[key] = value;
  }

  try {
    const result = await listAdminUsers(access, params);
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof AdminInputError) {
      return NextResponse.json(
        { ok: false, error: "invalid_query", message: error.message },
        { status: 400, headers: NO_STORE },
      );
    }
    if (error instanceof RepositoryUnsupportedError) {
      return NextResponse.json(
        { ok: false, error: "unsupported", message: error.message },
        { status: 501, headers: NO_STORE },
      );
    }
    // No partial payload on failure; details stay in the server log only.
    console.error("[admin-api] users list failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      { ok: false, error: "internal_error", message: "دریافت فهرست کاربران ناموفق بود." },
      { status: 500, headers: NO_STORE },
    );
  }
}
