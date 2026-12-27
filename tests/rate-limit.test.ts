import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, clientIpFromHeaders, resetRateLimits } from "@/lib/rate-limit";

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
