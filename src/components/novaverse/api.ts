"use client";

// Tiny client helper for NovaVerse mutations.
//
// All rules live on the server; this module only turns a JSON response into
// either a typed success or a human-readable Persian message. It never decides
// whether an action is allowed.

export type NovaVerseApiResult<T> = { ok: true; data: T } | { ok: false; error: string; message: string };

const MESSAGES: Record<string, string> = {
  unauthorized: "برای این کار باید وارد حساب شوی.",
  account_disabled: "حساب شما غیرفعال است.",
  novaverse_disabled: "این بخش موقتاً غیرفعال است.",
  rate_limited: "درخواست‌ها زیاد شده؛ چند لحظه صبر کن و دوباره تلاش کن.",
  invalid_body: "درخواست نامعتبر است؛ صفحه را دوباره بارگذاری کن.",
  invalid_code: "کد ارسال‌شده معتبر نیست.",
  invalid_step: "این مرحله معتبر نیست.",
  invalid_selection: "پاسخ انتخاب‌شده معتبر نیست.",
  unknown_boss: "این باس پیدا نشد.",
  unknown_step: "این مرحله پیدا نشد.",
  locked: "این بخش هنوز برای تو باز نشده است.",
  failed_check: "ارزیابی سرور قبول نکرد؛ کدت را اصلاح کن.",
  already: "قبلاً ثبت شده است.",
  incomplete: "هنوز شرط این مأموریت کامل نشده.",
  not_found: "موردی پیدا نشد.",
  not_friend: "دوئل فقط با دوستان امکان‌پذیر است.",
  blocked: "این کاربر مسدود است.",
  self: "این عملیات روی خودت ممکن نیست.",
  conflict: "این درخواست با وضعیت فعلی هم‌خوان نیست.",
  full: "ظرفیت گروه پر است.",
  limit: "تعداد درخواست‌های باز زیاد است؛ اول آن‌ها را تمام کن.",
  insufficient: "سکهٔ کافی نداری.",
  owned: "این آیتم را داری.",
  not_purchasable: "این آیتم فقط از راه بازی به دست می‌آید.",
  not_owned: "این آیتم را نداری.",
  not_equippable: "این آیتم قابل تجهیز نیست.",
  expired: "زمان این چالش تمام شده است.",
  finished: "این دوئل بسته شده است.",
  invalid_action: "عملیات نامعتبر است.",
  invalid_item: "آیتم نامعتبر است.",
  invalid_name: "نام گروه باید بین ۳ تا ۴۰ نویسه باشد.",
  invalid_identifier: "ایمیل یا نام کاربری معتبر وارد کن.",
  invalid_quest_key: "مأموریت نامعتبر است.",
  no_challenge: "چالش امروز آماده نیست.",
  server_error: "خطای سرور؛ دوباره تلاش کن.",
};

export async function postNovaVerse<T = Record<string, unknown>>(
  path: string,
  body: Record<string, unknown> = {},
): Promise<NovaVerseApiResult<T>> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || payload.ok === false) {
      const code = typeof payload.error === "string" ? payload.error : "server_error";
      return {
        ok: false,
        error: code,
        message:
          (typeof payload.message === "string" && payload.message) ||
          MESSAGES[code] ||
          MESSAGES.server_error,
      };
    }
    return { ok: true, data: payload as T };
  } catch {
    return { ok: false, error: "network", message: "ارتباط با سرور برقرار نشد؛ اتصالت را بررسی کن." };
  }
}

export function errorMessage(code: string): string {
  return MESSAGES[code] ?? MESSAGES.server_error;
}
