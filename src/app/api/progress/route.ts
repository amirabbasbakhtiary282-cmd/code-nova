import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";

export const dynamic = "force-dynamic";

/** Authoritative progress snapshot for the logged-in user. */
export async function GET() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (access.status === "disabled") {
    return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  }
  const userId = access.account.id;

  const progress = await getRepositories().progress.getSnapshot(userId);
  return NextResponse.json({ ok: true, progress });
}
