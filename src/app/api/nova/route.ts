import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { can } from "@/server/authz/permissions";
import { getRepositories } from "@/server/repositories";
import { askNova } from "@/server/services/nova-ai";
import { getNovaConfig } from "@/server/ai/config";
import { peekNovaUsage } from "@/server/ai/usage";
import { getNovaProviderStatus, parseNovaRequest } from "@/server/ai/provider";
import { capabilityForIntent, NOVA_CAPABILITIES } from "@/server/ai/types";

export const dynamic = "force-dynamic";

/**
 * Nova AI entry point. Authenticated accounts only (401/403 like the rest of
 * the account surface). The `feedback` capability additionally requires the
 * `admin:feedback:view` permission (roles read fresh from the DB).
 * GET returns the honest engine status for UI badges: which engine is live,
 * the caller's remaining quota — never a claim of an external model that is
 * not actually configured.
 */
export async function GET() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (access.status === "disabled") {
    return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  }
  const config = getNovaConfig();
  return NextResponse.json({
    ok: true,
    provider: config.externalEnabled ? config.provider : "internal",
    modelLabel: config.modelLabel,
    externalEnabled: config.externalEnabled,
    capabilities: [...NOVA_CAPABILITIES],
    // Secret-free provider chain status (kinds/models/priority only).
    providers: getNovaProviderStatus().providers,
    quota: peekNovaUsage(access.account.id),
  });
}

export async function POST(request: Request) {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (access.status === "disabled") {
    return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  }
  const userId = access.account.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }

  const parsed = parseNovaRequest(body);
  if (!parsed) {
    return NextResponse.json({ ok: false, error: "invalid_nova_request" }, { status: 400 });
  }

  // Feedback AI triages user feedback — staff surface, deny-by-default.
  if (capabilityForIntent(parsed.intent) === "feedback") {
    const roles = await getRepositories().roles.listRolesForUser(userId).catch(() => [] as string[]);
    if (!can(roles, "admin:feedback:view")) {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }
  }

  const result = await askNova(userId, parsed);
  if (!result.ok) {
    const headers: Record<string, string> = {};
    if (result.retryAfterSeconds) headers["Retry-After"] = String(result.retryAfterSeconds);
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        ...(result.flags ? { flags: result.flags } : {}),
        ...(result.quota ? { quota: result.quota } : {}),
      },
      { status: result.status, headers },
    );
  }

  return NextResponse.json({ ok: true, response: result.response, quota: result.quota });
}
