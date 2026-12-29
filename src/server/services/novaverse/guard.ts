// NovaVerse request guards shared by route handlers and server actions.
//
// These run AFTER the session/account check (src/server/authz/account.ts) and
// add two layers:
//   • feature-flag gate (NOVAVERSE_ENABLED) — a kill switch, not security;
//   • per-user fixed-window rate limits, so a scripting client cannot hammer
//     quest claims / boss submissions / purchases.
//
// The limiter is in-process (see src/lib/rate-limit.ts) and therefore defense
// in depth: a horizontally scaled deployment must keep the same limits at the
// reverse proxy. Documented limitation, not a silent one.
import { checkRateLimit } from "@/lib/rate-limit";
import { NOVAVERSE_RATE_LIMITS, isNovaVerseEnabled } from "@/features/novaverse/config";

export type NovaVerseAction = keyof typeof NOVAVERSE_RATE_LIMITS;

export interface QuotaResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function consumeNovaVerseQuota(
  userId: number,
  action: NovaVerseAction,
  now: number = Date.now(),
): QuotaResult {
  const config = NOVAVERSE_RATE_LIMITS[action];
  const result = checkRateLimit(`novaverse:${action}:${userId}`, config.limit, config.windowMs, now);
  return {
    ok: result.ok,
    remaining: result.remaining,
    retryAfterSeconds: Math.max(1, Math.ceil((result.resetAt - now) / 1000)),
  };
}

export function novaVerseEnabled(): boolean {
  return isNovaVerseEnabled();
}
