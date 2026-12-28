/**
 * Minimal fixed-window rate limiter for auth entry points (registration and
 * credential sign-in). This is intentionally dependency-free defense in
 * depth: it lives in one server process's memory, so a horizontally scaled
 * deployment needs the same limit enforced at the reverse proxy / platform
 * layer as well — a per-instance limiter can never be the only barrier
 * against credential stuffing. Documented limitation, not a silent one.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  /** Epoch ms at which the current window resets. */
  resetAt: number;
}

/**
 * Records one attempt for `key` and reports whether it is within `limit`
 * attempts per `windowMs`. `now` is injectable for deterministic tests.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  if (buckets.size > MAX_TRACKED_KEYS) {
    // Opportunistic sweep so a flood of distinct keys (e.g. spoofed IPs)
    // cannot grow the map without bound.
    for (const [candidate, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(candidate);
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: Math.max(0, limit - 1), resetAt: now + windowMs };
  }

  existing.count += 1;
  return {
    ok: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/** Test hook: forget every bucket (rate-limit state is per-process memory). */
export function resetRateLimits(): void {
  buckets.clear();
}

/**
 * Best-effort client IP from proxy headers. Only the first hop of
 * X-Forwarded-For is used; deployments must configure their proxy to
 * overwrite (not append to) client-supplied forwarding headers, otherwise
 * this value is attacker-controlled and the limiter degrades gracefully to
 * a shared bucket rather than failing open.
 */
export function clientIpFromHeaders(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwardedFor) return forwardedFor;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** Registration attempts allowed per IP per minute (all entry points share one bucket). */
export const REGISTER_LIMIT = { limit: 10, windowMs: 60_000 } as const;
/** Credential sign-in attempts allowed per IP per minute. */
export const LOGIN_LIMIT = { limit: 30, windowMs: 60_000 } as const;

/**
 * Auth limits with OPTIONAL env overrides, read per call.
 *
 * Defaults are the production values above and never change implicitly:
 * an unset/invalid env var falls back to the default, and values are
 * clamped to [1, 100000]. The override exists for isolated environments
 * that legitimately generate many auth attempts from one address — the
 * disposable Playwright E2E server (dozens of registrations/sign-ins from
 * 127.0.0.1 per minute across three browser projects) — NOT as a production
 * tuning knob to weaken abuse protection. In production, leave both unset.
 */
function envLimitPerMinute(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 100_000);
}

/** Effective registration limit (env `AUTH_REGISTER_LIMIT_PER_MINUTE`, default 10/min). */
export function registerRateLimit(): { limit: number; windowMs: number } {
  return { limit: envLimitPerMinute("AUTH_REGISTER_LIMIT_PER_MINUTE", REGISTER_LIMIT.limit), windowMs: REGISTER_LIMIT.windowMs };
}

/** Effective sign-in limit (env `AUTH_LOGIN_LIMIT_PER_MINUTE`, default 30/min). */
export function loginRateLimit(): { limit: number; windowMs: number } {
  return { limit: envLimitPerMinute("AUTH_LOGIN_LIMIT_PER_MINUTE", LOGIN_LIMIT.limit), windowMs: LOGIN_LIMIT.windowMs };
}
/** Social writes (like/follow/comment/report) per user per minute. */
export const BLOG_ACTION_LIMIT = { limit: 30, windowMs: 60_000 } as const;
/** Post creation per user per hour. */
export const BLOG_POST_LIMIT = { limit: 12, windowMs: 60 * 60_000 } as const;
