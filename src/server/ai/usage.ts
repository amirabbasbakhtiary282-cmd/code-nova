// Nova AI — per-user usage quota (in-process fixed windows).
//
// Two windows are enforced server-side for every Nova request:
//   - per-minute burst limit (cost spike / abuse protection)
//   - per-day hard quota (budget protection for external providers)
// State lives in process memory, exactly like src/lib/rate-limit.ts: a
// horizontally scaled deployment must ALSO enforce these at the platform
// layer. Durable accounting of what was consumed is written to the audit log
// by the service (intent + model + token estimates, never message content).
import { getNovaConfig } from "@/server/ai/config";

interface Bucket {
  /** UTC day key, e.g. 2026-12-28 */
  dayKey: string;
  dayCount: number;
  /** Epoch-minute key */
  minuteKey: number;
  minuteCount: number;
}

const buckets = new Map<number, Bucket>();
const MAX_TRACKED_USERS = 10_000;

export interface NovaUsageSnapshot {
  usedToday: number;
  remainingToday: number;
  dailyQuota: number;
  usedThisMinute: number;
  remainingThisMinute: number;
  perMinuteLimit: number;
  /** Epoch ms when the current minute window resets. */
  minuteResetAt: number;
  /** Epoch ms when the current day window resets (next UTC midnight). */
  dayResetAt: number;
}

export interface NovaQuotaDecision {
  ok: boolean;
  /** "minute" | "day" when blocked, null when allowed */
  blockedBy: "minute" | "day" | null;
  retryAfterSeconds: number;
  usage: NovaUsageSnapshot;
}

function dayKeyOf(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function nextMidnight(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

function bucketFor(userId: number, now: number): Bucket {
  let bucket = buckets.get(userId);
  const dayKey = dayKeyOf(now);
  const minuteKey = Math.floor(now / 60_000);
  if (!bucket) {
    bucket = { dayKey, dayCount: 0, minuteKey, minuteCount: 0 };
    buckets.set(userId, bucket);
  }
  if (bucket.dayKey !== dayKey) {
    bucket.dayKey = dayKey;
    bucket.dayCount = 0;
  }
  if (bucket.minuteKey !== minuteKey) {
    bucket.minuteKey = minuteKey;
    bucket.minuteCount = 0;
  }
  return bucket;
}

function snapshot(userId: number, now: number): NovaUsageSnapshot {
  const config = getNovaConfig();
  const bucket = bucketFor(userId, now);
  return {
    usedToday: bucket.dayCount,
    remainingToday: Math.max(0, config.dailyQuota - bucket.dayCount),
    dailyQuota: config.dailyQuota,
    usedThisMinute: bucket.minuteCount,
    remainingThisMinute: Math.max(0, config.perMinuteLimit - bucket.minuteCount),
    perMinuteLimit: config.perMinuteLimit,
    minuteResetAt: (bucket.minuteKey + 1) * 60_000,
    dayResetAt: nextMidnight(now),
  };
}

/** Current usage without consuming quota (safe to call on every GET). */
export function peekNovaUsage(userId: number, now: number = Date.now()): NovaUsageSnapshot {
  return snapshot(userId, now);
}

/**
 * Consume one unit of quota for `userId`. Blocked requests do NOT consume.
 * `now` is injectable for deterministic tests.
 */
export function consumeNovaQuota(userId: number, now: number = Date.now()): NovaQuotaDecision {
  if (buckets.size > MAX_TRACKED_USERS) {
    const today = dayKeyOf(now);
    for (const [candidate, bucket] of buckets) {
      if (bucket.dayKey !== today) buckets.delete(candidate);
    }
  }
  const config = getNovaConfig();
  const bucket = bucketFor(userId, now);

  if (bucket.minuteCount >= config.perMinuteLimit) {
    return {
      ok: false,
      blockedBy: "minute",
      retryAfterSeconds: Math.max(1, Math.ceil(((bucket.minuteKey + 1) * 60_000 - now) / 1000)),
      usage: snapshot(userId, now),
    };
  }
  if (bucket.dayCount >= config.dailyQuota) {
    return {
      ok: false,
      blockedBy: "day",
      retryAfterSeconds: Math.max(1, Math.ceil((nextMidnight(now) - now) / 1000)),
      usage: snapshot(userId, now),
    };
  }
  bucket.minuteCount += 1;
  bucket.dayCount += 1;
  return { ok: true, blockedBy: null, retryAfterSeconds: 0, usage: snapshot(userId, now) };
}

/** Test hook: forget all usage (per-process state). */
export function resetNovaUsage(): void {
  buckets.clear();
}
