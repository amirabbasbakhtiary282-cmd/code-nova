import { NextResponse } from "next/server";
import { activeAccountId } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";

export const dynamic = "force-dynamic";

/**
 * Tiny endpoint consumed by the header bell. Returns only a count for the
 * signed-in account — never the notifications themselves (those load on the
 * /notifications page). Guests get 401; the bell simply stays hidden.
 */
export async function GET() {
  const userId = await activeAccountId();
  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  try {
    const unread = await getRepositories().blog.unreadNotificationCount(userId);
    return NextResponse.json({ unread }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[notifications] unread count failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
