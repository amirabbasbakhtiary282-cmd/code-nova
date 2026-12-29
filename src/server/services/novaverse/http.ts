// Shared helpers for the NovaVerse route handlers.
//
// Every mutation route goes through `novaverseRoute`, which — in this order —
//   1. checks the feature flag,
//   2. proves the session belongs to an active account,
//   3. applies the per-user rate limit,
//   4. validates the JSON body shape/size,
//   5. runs the handler and maps thrown domain errors to status codes.
// Authorization never depends on anything the client sent.
import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { isNovaVerseEnabled, NOVAVERSE_TIMEZONE } from "@/features/novaverse/config";
import { resolveSeason } from "@/features/novaverse/catalog";
import { consumeNovaVerseQuota, type NovaVerseAction } from "./guard";
import { SocialError } from "./social";

const MAX_BODY_BYTES = 220_000; // code submissions are the largest payload

export interface NovaVerseRouteContext {
  userId: number;
  seasonId: string;
  timeZone: string;
  now: Date;
  body: Record<string, unknown>;
}

export type NovaVerseHandler = (
  context: NovaVerseRouteContext,
  routeContext?: unknown,
) => Promise<NextResponse>;

export function jsonError(status: number, error: string, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return null;
    raw = text.length === 0 ? {} : JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

export function novaverseRoute(action: NovaVerseAction, handler: NovaVerseHandler) {
  return async (request: Request, routeContext?: unknown): Promise<NextResponse> => {
    if (!isNovaVerseEnabled()) {
      return jsonError(503, "novaverse_disabled");
    }
    const access = await getActiveAccount();
    if (access.status === "unauthenticated") return jsonError(401, "unauthorized");
    if (access.status === "disabled") return jsonError(403, "account_disabled");
    const userId = access.account.id;

    const quota = consumeNovaVerseQuota(userId, action);
    if (!quota.ok) {
      return NextResponse.json(
        { ok: false, error: "rate_limited", retryAfterSeconds: quota.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } },
      );
    }

    const body = await readBody(request);
    if (body === null) return jsonError(400, "invalid_body");

    const now = new Date();
    const timeZone = NOVAVERSE_TIMEZONE;
    const seasonId = resolveSeason(now, timeZone).id;
    try {
      return await handler({ userId, seasonId, timeZone, now, body }, routeContext);
    } catch (error) {
      return mapError(error);
    }
  };
}

function mapError(error: unknown): NextResponse {
  if (error instanceof SocialError) {
    const status =
      error.code === "not_found"
        ? 404
        : error.code === "forbidden" || error.code === "blocked" || error.code === "not_friend"
          ? 403
          : error.code === "conflict"
            ? 409
            : error.code === "expired"
              ? 410
              : error.code === "limit"
                ? 429
                : 400;
    return jsonError(status, error.code, { message: error.message });
  }
  console.error("[novaverse] unhandled route error", error instanceof Error ? error.name : "unknown");
  return jsonError(500, "server_error");
}

/** Positive integer guard for ids coming from JSON. */
export function positiveId(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Bounded string guard (trimmed) for free-text fields. */
export function boundedString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

/** JSON editor snapshot as a string (the validator parses it again). */
export function codeSnapshot(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_BODY_BYTES) return null;
  return value;
}
