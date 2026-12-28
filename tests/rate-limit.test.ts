import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  clientIpFromHeaders,
  loginRateLimit,
  LOGIN_LIMIT,
  registerRateLimit,
  REGISTER_LIMIT,
  resetRateLimits,
} from "@/lib/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows up to the limit, then blocks until the window resets", () => {
    const now = 1_000_000;
    expect(checkRateLimit("ip-a", 3, 60_000, now).ok).toBe(true);
    expect(checkRateLimit("ip-a", 3, 60_000, now).ok).toBe(true);
    expect(checkRateLimit("ip-a", 3, 60_000, now).ok).toBe(true);
    const blocked = checkRateLimit("ip-a", 3, 60_000, now);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.resetAt).toBe(now + 60_000);

    // After the window, the same key is allowed again.
    expect(checkRateLimit("ip-a", 3, 60_000, now + 60_001).ok).toBe(true);
  });

  it("keeps buckets independent per key", () => {
    const now = 5_000;
    for (let i = 0; i < 3; i += 1) checkRateLimit("ip-a", 2, 60_000, now);
    expect(checkRateLimit("ip-a", 2, 60_000, now).ok).toBe(false);
    expect(checkRateLimit("ip-b", 2, 60_000, now).ok).toBe(true);
    expect(checkRateLimit("register:ip-a", 2, 60_000, now).ok).toBe(true);
  });
});

describe("clientIpFromHeaders", () => {
  it("prefers the first X-Forwarded-For hop, then x-real-ip, then unknown", () => {
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("auth rate-limit env overrides", () => {
  const KEYS = ["AUTH_REGISTER_LIMIT_PER_MINUTE", "AUTH_LOGIN_LIMIT_PER_MINUTE"] as const;
  const saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of KEYS) saved[k] = process.env[k];
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("keeps the production defaults when the env vars are unset", () => {
    delete process.env.AUTH_REGISTER_LIMIT_PER_MINUTE;
    delete process.env.AUTH_LOGIN_LIMIT_PER_MINUTE;
    expect(registerRateLimit()).toEqual({ limit: REGISTER_LIMIT.limit, windowMs: 60_000 });
    expect(loginRateLimit()).toEqual({ limit: LOGIN_LIMIT.limit, windowMs: 60_000 });
    expect(REGISTER_LIMIT.limit).toBe(10);
    expect(LOGIN_LIMIT.limit).toBe(30);
  });

  it("honors valid overrides and clamps absurd values", () => {
    process.env.AUTH_REGISTER_LIMIT_PER_MINUTE = "1000";
    process.env.AUTH_LOGIN_LIMIT_PER_MINUTE = "3";
    expect(registerRateLimit().limit).toBe(1000);
    expect(loginRateLimit().limit).toBe(3);
    process.env.AUTH_REGISTER_LIMIT_PER_MINUTE = "999999999";
    expect(registerRateLimit().limit).toBe(100_000);
  });

  it("falls back to the production default on invalid values (never fails open to unlimited)", () => {
    for (const bad of ["0", "-5", "abc", "1.5", ""]) {
      process.env.AUTH_REGISTER_LIMIT_PER_MINUTE = bad;
      expect(registerRateLimit().limit).toBe(REGISTER_LIMIT.limit);
    }
  });
});
