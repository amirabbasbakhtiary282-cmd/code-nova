import { NextResponse } from "next/server";
import { registerUser, RegistrationError } from "@/server/services/auth-service";
import { checkRateLimit, clientIpFromHeaders, registerRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Abuse guard before any parsing/hashing work. Shares its bucket with the
  // register server action, so neither entry point can be used to bypass the
  // other. Per-instance memory limiter — see src/lib/rate-limit.ts.
  const registerLimit = registerRateLimit();
  const rate = checkRateLimit(
    `register:${clientIpFromHeaders(request.headers)}`,
    registerLimit.limit,
    registerLimit.windowMs,
  );
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "تعداد تلاش‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کن." },
      { status: 429, headers: { "retry-after": String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "بدنه درخواست JSON معتبر نیست." }, { status: 400 });
  }

  try {
    const user = await registerUser(body);
    return NextResponse.json({ ok: true, user }, { status: 201 });
  } catch (error) {
    if (error instanceof RegistrationError) {
      const status = error.code === "exists" ? 409 : error.code === "closed" ? 403 : 400;
      return NextResponse.json({ ok: false, error: error.message }, { status });
    }
    console.error("[register] unexpected error:", error);
    return NextResponse.json({ ok: false, error: "خطای سرور در ثبت‌نام." }, { status: 500 });
  }
}
