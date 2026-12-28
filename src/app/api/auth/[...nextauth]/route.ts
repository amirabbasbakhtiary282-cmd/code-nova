import { NextResponse, type NextRequest } from "next/server";
import { handlers } from "@/auth";
import { checkRateLimit, clientIpFromHeaders, loginRateLimit } from "@/lib/rate-limit";

export const { GET } = handlers;

/**
 * Credential sign-ins are the brute-force-sensitive POST on this route, so
 * they get a per-IP attempt budget before Auth.js touches the database or
 * bcrypt. Other Auth.js POSTs (sign-out, session refresh) pass through.
 * Per-instance in-memory limiter — pair with a proxy limit in production
 * (see src/lib/rate-limit.ts).
 */
export async function POST(request: NextRequest) {
  const { pathname } = new URL(request.url);
  if (pathname.includes("/callback/credentials")) {
    const loginLimit = loginRateLimit();
    const rate = checkRateLimit(
      `login:${clientIpFromHeaders(request.headers)}`,
      loginLimit.limit,
      loginLimit.windowMs,
    );
    if (!rate.ok) {
      return NextResponse.json(
        { error: "تعداد تلاش‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کن." },
        { status: 429, headers: { "retry-after": String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))) } },
      );
    }
  }
  return handlers.POST(request);
}
