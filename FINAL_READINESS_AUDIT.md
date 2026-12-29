# FINAL READINESS AUDIT — CodeNova

> تاریخ: 2026-12-29 (UTC) · شاخه کاری: `arena/4d3f50af-code-nova` · مبنا:
> `main` @ `cc1c00388b7fc2d52256807854cc67bfe1eb76ef` (ادغام PR #14 — با `gh pr view 14`
> تأیید شد: state=MERGED، mergeCommit=cc1c003). هیچ تغییر Production انجام نشد:
> نه Deploy، نه Migration/Seed/SQL روی دیتابیس واقعی، نه تغییر Secret/Env.

---

## ۱. وضعیت ابتدایی (ممیزی واقعی، نه ادعای مستندات)

- مخزن روی HEAD `main` (ادغام PR #14: «Nova AI + Projects/Certificates + Offline PWA»)
  بود؛ working tree تمیز؛ شاخه کاری از همان کامیت ساخته شد.
- **Baseline سبز پیش از هر تغییر:** typecheck ✅، lint ✅، **۴۱۱/۴۱۱ تست Vitest** ✅،
  `qa:content` ✅ (۱۰ دوره، ۸۲ درس، ۱۶۴ تمرین)، `qa:quizzes` ✅ (۲۹۶ سؤال)،
  `qa:db:pg` ✅ (migration+seed idempotent روی PostgreSQL درون‌فرآیندی)،
  production build ✅ (بدون نیاز به DB در زمان build).
- `npm audit`: **۱۲ آسیب‌پذیری** (۵ high، ۷ moderate) — جزئیات در بخش ۶.
- شکاف‌های شناسایی‌شده در ممیزی:
  1. Content Studio فقط وضعیت دودویی `draft|published` داشت؛ چرخه درخواستی
     **Draft → Review → Approved → Published** و تفکیک مجوز نویسنده/بازبین وجود نداشت.
  2. صفحه خطای استاندارد 500 (`error.tsx`/`global-error.tsx`) و `sitemap`/`robots` وجود نداشت.
  3. سطح «تنظیمات حساب و امنیت» در پروفایل (وضعیت نشست، خروج از دستگاه، لینک
     ترجیحات اعلان و حریم خصوصی پروژه‌ها) وجود نداشت.
  4. آسیب‌پذیری‌های وابستگی (بخش ۶).
  5. مستندات README با واقعیت کد ناهماهنگ بود (تعداد تست ۳۶۹، «AI tutor خارج از
     محدوده» در حالی که Nova AI پیاده شده بود).

## ۲. قابلیت‌هایی که از قبل کامل و سالم بودند (تأیید با خواندن کد و اجرای تست)

- هسته آموزشی: ۱۰ دوره / ۸۲ درس / ۱۶۴ تمرین با QA واقعی؛ موتور کوییز با کلید
  پاسخ سمت سرور و آستانه ۶۰٪؛ پیشرفت local-first + sync؛ Lab با Monaco و
  iframe sandbox؛ streak/stats/achievements.
- Auth: NextAuth v5 Credentials + JWT، bcrypt، login با timing-equalized،
  چرخه فعال/غیرفعال‌سازی حساب با اعمال در هر درخواست (`getActiveAccount`).
- Admin کامل (PRهای #۱۰–#۱۴): ماتریس RBAC ۸ نقش با deny-by-default، مدیریت
  کاربران/نقش‌ها با advisory lock و audit، دوره‌ها، Content Studio (ویرایشگر +
  snapshot + rollback)، گزارش‌ها، audit viewer، تنظیمات اجراشونده، مدیریت وبلاگ.
- Nova Blog: انتشار/ویرایش، دنبال‌کردن، لایک، کامنت/پاسخ، feedهای
  For You/Latest/Popular، گزارش محتوا، اعلان دنبال‌کننده، صفحه نویسنده.
- Nova AI: موتور داخلی rule-based (۶ ماژول)، provider خارجی اختیاری،
  محافظت Prompt Injection، redaction، quota per-minute+daily، timeout/fallback،
  بدون افشای کلید پاسخ آزمون (بخش‌های `src/server/ai/guard.ts`, `usage.ts`,
  `src/server/services/nova-ai.ts` خوانده و تأیید شد).
- Projects/Certificates/Portfolio: repositoryهای owner-scoped (ضد IDOR تأیید
  شد در `src/app/api/projects/[id]/route.ts`)، صدور گواهی با گیت تکمیل واقعی،
  کد یکتا + QR + صفحه اعتبارسنجی عمومی.
- PWA: manifest، `sw.js` نسخه‌دار v3 با احترام به `no-store`/`private`،
  offline fallback، resync پس از قطعی.
- جست‌وجوی سراسری با PostgreSQL FTS + نرمال‌سازی فارسی؛ اعلان‌ها با ترجیحات
  per-category و ساعت سکوت؛ onboarding قابل رد؛ sitemap از نظر مسیرها موجود نبود (بخش ۴).

## ۳. قابلیت‌های ناقص/شکننده که اصلاح شدند

1. **Content Studio lifecycle** — از `draft|published` به چهار وضعیت با
   state-machine سمت سرور و تفکیک نقش نویسنده/بازبین ارتقا یافت (بخش ۴).
2. **صفحات خطا و SEO** — 500 استاندارد + global-error + sitemap + robots اضافه شد.
3. **تنظیمات حساب و امنیت در پروفایل** — کارت واقعی با توضیح صادقانه مدل نشست
   (JWT بدون وضعیت؛ شمارش دستگاه‌ها ممکن نیست) اضافه شد.
4. **وابستگی‌های آسیب‌پذیر** — ۵ مورد high/moderate قابل‌رفع رفع شد.
5. **مستندات** — README/ADMIN/SECURITY/ROADMAP/PROJECT_CONTEXT/DEVELOPMENT_ROADMAP
   با واقعیت کد هماهنگ شد.

## ۴. دقیقاً چه چیزی اضافه/اصلاح شد (کامیت‌های این شاخه)

| کامیت | محتوا |
| --- | --- |
| `ee6d31d` | `fix(deps+ux)`: overrideهای `postcss-selector-parser@7.2.1`, `mysql2@3.27.0`, `dompurify@3.5.2`؛ `src/app/error.tsx` + `global-error.tsx`؛ `src/app/sitemap.ts` (request-time، fallback فایل محتوا) + `src/app/robots.ts` + `NEXT_PUBLIC_SITE_URL` در `.env.example`؛ کارت «تنظیمات حساب و امنیت» در `src/app/profile/profile-client.tsx` |
| `e9cdee9` | `feat(content-studio)`: چرخه کامل Draft→Review→Approved→Published؛ مجوز جدید `admin:content:review`؛ جدول گذارها در `CONTENT_STATUS_TRANSITIONS` (اعتبارسنجی در تراکنش repository)؛ audit actionهای جدید؛ UI دکمه‌های چرخه + badge + فیلتر؛ تست‌های جدید |
| (کامیت مستندات) | این سند + هماهنگ‌سازی README/ADMIN/SECURITY/ROADMAP/PROJECT_CONTEXT/DEVELOPMENT_ROADMAP |

### مهم‌ترین فایل‌های تغییرکرده
- `src/server/repositories/types.ts` — `ContentStatus` چهار حالته + جدول گذارها
- `src/server/repositories/postgres-content-admin.ts` — اعتبارسنجی گذار،
  `contentTransitionAudit`، اصلاح `toStatus` (داده ناشناخته هرگز «published» نیست)
- `src/server/authz/permissions.ts` — `admin:content:review`؛ نقش `reviewer`
  = tier بازبینی (blog + content) بدون حق ویرایش
- `src/server/services/admin-content.ts` — نگاشت عملیات→(وضعیت هدف، مجوز)،
  پیام‌های فارسی، فیلتر وضعیت چهارگانه
- `src/app/admin/(panel)/content/actions.ts` — مرز `content:view` + مجوز
  per-operation در service؛ عملیات‌های جدید
- `src/components/admin/content/lifecycle-actions.tsx` (جدید)،
  `content-badges.tsx`، `lesson-filters.tsx`، صفحات ویرایشگر درس/تمرین
- `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/error.tsx`,
  `src/app/global-error.tsx` (همه جدید)
- `src/app/profile/profile-client.tsx` — کارت حساب و امنیت
- `tests/content-studio.test.ts`, `tests/admin-permissions.test.ts` — پوشش
  چرخه کامل، رد انتشار مستقیم پیش‌نویس، تفکیک tierها، ماتریس مجوز
- `e2e/admin-content.spec.ts` — سناریوی E2E به‌روزرسانی شد تا کل چرخه
  (ارسال بازبینی → تأیید → انتشار → لغو انتشار) را در مرورگر واقعی بسنجد.
- `src/components/admin/action-feedback.tsx` (جدید) + بنر بازخورد در
  `src/app/admin/(panel)/layout.tsx` و `feedback="banner"` در
  `confirm-action.tsx`/`lifecycle-actions.tsx` — رفع شکست واقعی CI:
  پیام موفقیت داخل خودِ دکمه رندر می‌شد و چون عملیات چرخه‌ای صفحه را
  revalidate می‌کرد، همان دکمه (با پیامش) در همان commit حذف می‌شد؛ بنابراین
  «برای بازبینی ارسال شد» هرگز دیده نمی‌شد. حالا پیام در یک بنر
  صفحه‌محور ثبت می‌شود که از refresh جان سالم به در می‌برد (۱۰ ثانیه
  خودش جمع می‌شود)؛ پیام خطا همچنان داخل دیالوگ می‌ماند.
- `e2e/support/editor.ts` + `e2e/flows.spec.ts` — رفع شکست واقعی CI در Lab:
  `page.keyboard.type()` تایپ به‌تایپ ارسال می‌کرد و Monaco زیر بار CI
  کاراکترها را گم می‌کرد (`console.log('PLAYWRIGHT_L))'`). حالا متن با یک
  input event درج می‌شود (و fallback با `insertText` روی textarea)؛ همان
  assertionهای محتوای مدل، خروجی کنسول و ماندگاری draft باقی است.
- `e2e/admin-users.spec.ts` — رفع flaky: assertion حالت خالی به نسخهٔ
  visible محدود شد (دو نسخه از پیام، یکی hidden، strict mode را می‌شکست).
- `package.json`/`package-lock.json` — overrideها

## ۵. ماتریس وضعیت قابلیت‌ها (پس از این جلسه)

| قابلیت | وضعیت | شاهد |
| --- | --- | --- |
| دوره‌ها/درس‌ها/تمرین‌ها/کوییز/پیشرفت/Lab | ✅ کامل و متصل به داده واقعی | qa:content، qa:quizzes، تست‌ها |
| Auth + چرخه حساب + RBAC ۸ نقشه | ✅ کامل، server-side، deny-by-default | permissions.ts، تست‌های ماتریس |
| Admin (users/courses/content/blog/reports/security/settings) | ✅ کامل؛ Content Studio با چرخه چهارمرحله‌ای + تفکیک نقش | ADMIN.md، content-studio.test |
| Nova AI داخلی + guardrails + quota | ✅ کامل؛ provider خارجی اختیاری | nova-ai.ts، ai/guard.ts، ai/usage.ts |
| Blog اجتماعی (feed/لایک/کامنت/فالو/گزارش) | ✅ کامل | blog.ts، تست‌ها |
| Projects/Portfolio/Certificates | ✅ کامل؛ owner-scoped؛ گیت صدور واقعی | projects.ts، certificates API |
| جست‌وجوی سراسری FTS فارسی | ✅ کامل | search.ts |
| اعلان‌ها + ترجیحات + Quiet Hours + Push wiring | ✅ کامل (تحویل Push نیازمند VAPID production) | notifications.ts، sw.js |
| PWA/Offline | ✅ کامل؛ کش امن با احترام به no-store/private | public/sw.js v3 |
| Design System / تم روشن-تاریک / RTL / responsive | ✅ یکپارچه (token layer موجود حفظ شد) | design-system.css |
| خطاهای استاندارد 404/500، sitemap، robots | ✅ اضافه شد در این جلسه | بخش ۴ |
| Onboarding، مسیر یادگیری، تنظیمات حساب/امنیت | ✅ موجود/تکمیل شد | profile-client.tsx |
| Health check امن | ✅ موجود (`/api/health`، فقط وضعیت read-only) | api/health |

## ۶. امنیت — یافته‌ها و رفع‌ها

**رفع‌شده:**
- `postcss-selector-parser` ≤6.1.5 (DoS کوادراتیک، moderate) → override 7.2.1.
- `mysql2` ≤3.24.6 (SQL injection در NO_BACKSLASH_ESCAPES، high) → override
  3.27.0. (این وابستگی فقط از مسیر مرجع Prisma/MariaDB می‌آید و در runtime
  اصلاً import نمی‌شود — تأیید با grep.)
- `dompurify` <3.5.0 (دور‌زدن SAFE_FOR_TEMPLATES، high؛ transitive از
  monaco-editor) → override 3.5.2.
- انتشار مستقیم پیش‌نویس توسط هر نقشی (شکاف governance) → state-machine سمت
  سرور؛ انتشار فقط از `approved` و فقط با `admin:content:review`.
- `toStatus` قبلی هر مقدار ناشناخته DB را «published» نشان می‌داد → اکنون
  fallback امن `draft` است.

**ممیزی‌شده و سالم (بدون تغییر لازم):** IDOR (owner-scoped repositories)،
XSS (ReactMarkdown بدون HTML خام، srcdoc escape، dompurify)، CSRF (Server
Actions + allowedOrigins)، SQL Injection (Drizzle/pg bind)، Open Redirect
(redirects.test)، Rate limit (nova quota، blog service، registration race)،
Privilege escalation (نقش‌ها فقط از DB، نه JWT فرم)، افشای داده (audit meta
بدون PII، error digest امن)، Race condition (advisory lock + تراکنش)، کش
PWA (no-store/private محترم است).

**باقی‌مانده در npm audit (۷، همگی dev-only، خارج از bundle runtime):**
`prisma`/`@prisma/config`/`effect` (ReDoS در ابزار کانفیگ مرجع؛ prisma فقط
مرجع/rollback است و اجرا نمی‌شود؛ ارتقای 8.x breaking و بی‌فایده بود) و
زنجیره `drizzle-kit`/`@esbuild-kit`/`esbuild` (ابزار تولید migration).
تصمیم: عمداً ارتقا نشد تا جریان migration پایدار بماند؛ مستند.

## ۷. نتایج واقعی تست‌ها

| بررسی | نتیجه |
| --- | --- |
| `npm run typecheck` | ✅ پاک (پیش و پس از تغییرات) |
| `npm run lint` | ✅ پاک |
| `npm test` (Vitest، PGlite) | ✅ **۴۱۱/۴۱۱ baseline → ۴۱۳/۴۱۳ نهایی** (+۲ تست جدید lifecycle/tier؛ هیچ تستی حذف/ضعیف نشد) |
| `qa:content` / `qa:quizzes` / `qa:db:pg` | ✅ هر سه |
| `npm run build` (production) | ✅ بدون نیاز به DB |
| Playwright E2E در sandbox | ⚠️ اجرا ممکن نیست (دانلود مرورگرها از CDN مسدود است — محدودیت واقعی محیط) |
| **Playwright E2E در GitHub Actions** (Chromium+Firefox+WebKit) | ✅ **سبز** — run `52444605884` (SHA `af9a97b`): **۱۱۷/۱۱۷ pass، بدون flaky**؛ هر ۴ جاب (quality/e2e/embedded/postgres) success |
| `npm audit` | ۱۲ → **۷** (باقی‌مانده dev-only، بخش ۶) |

## ۸–۱۰. SHA، PRها و CI

- **آخرین SHA شاخه `main`:** `cc1c00388b7fc2d52256807854cc67bfe1eb76ef`
  (تغییری نکرده؛ این جلسه روی شاخه کاری بود و PR #15 هنوز ادغام نشده).
- **PRهای ادغام‌شده:** #10، #11، #13، #14 (از جلسات قبل؛ #14 تأیید با
  `gh pr view 14`). **PR جدید این جلسه: #15** (`Final readiness: dependency
  hardening, error/SEO surfaces, account security card` + کامیت lifecycle) —
  وضعیت: OPEN، CI سبز (SHA `af9a97b`)، منتظر بازبینی/ادغام مالک.
- **CI نهایی:** روی شاخه کاری هر دو run (push + pull_request) با **۴/۴ جاب
  success** — از جمله E2E واقعی سه‌مرورگری (۱۱۷/۱۱۷) و تست روی سرویس
  PostgreSQL واقعی. سه شکست Content Studio (کروم/فایرفاکس/وکیت) و شکست Lab
  که پیش از این رفع، CI را قرمز می‌کردند، با علت‌زدایی واقعی رفع شدند
  (نه skip، نه افزایش timeout): `3b7f1fd` و `af9a97b`.

## ۱۱. محدودیت‌های باقی‌مانده (صادقانه)

1. E2E در sandbox محلی اجرا نمی‌شود (CDN مرورگرها مسدود)؛ جایگزین واقعی‌اش
   CI گیت‌هاب است که سبز است. اگر مالک بخواهد، سناریوهای بیشتری به
   `e2e/` اضافه می‌شود و در CI اجرا می‌شود.
2. تحویل واقعی Web Push نیازمند کلیدهای VAPID در محیط production است
   (کد کامل است؛ بدون کلید، اعلان in-app کامل کار می‌کند).
3. Provider خارجی LLM عمداً خاموش است تا مالک API Key تعیین کند؛ موتور
   داخلی تجربه کامل را بدون آن پوشش می‌دهد.
4. Runner ایزوله برای اجرای کد نامطمئن غیرمرورگری وجود ندارد (هشدار
   docs/SECURITY.md؛ Lab مرورگری سندباکس‌شده است).
5. حذف دائمی حساب کاربری عمداً به تعویق افتاده (فقط غیرفعال‌سازی وجود دارد).
6. مدیریت session/دستگاه‌ها: JWT بدون وضعیت است؛ فهرست/باطل‌سازی دستگاه
   منفرد ممکن نیست (در UI و docs صادقانه گفته شده؛ غیرفعال‌سازی حساب،
   دسترسی را در درخواست بعدی قطع می‌کند).
7. i18n: فقط فارسی RTL (معماری locale پایه موجود است؛ مسیریابی /fa–/en ساخته نشده).
8. ۷ آسیب‌پذیری dev-only در npm audit (بخش ۶) — رفع آن‌ها نیازمند ارتقای
   breaking ابزار مرجع است و عمداً انجام نشد.

## ۱۲. کارهایی که نیازمند اقدام دستی مالک هستند

1. **بازبینی و ادغام PR #15** (CI سبز است؛ ادغام عمداً به مالک سپرده شد
   چون مأموریت ادغام را مشروط به «تمام بررسی‌های لازم» کرده و تصمیم نهایی
   انتشار با مالک است).
2. در محیط production (خارج از این جلسه، طبق محدودیت‌های مأموریت):
   - تنظیم `NEXT_PUBLIC_SITE_URL` (یا `AUTH_URL`) روی origin واقعی HTTPS
     برای sitemap/robots و کوکی `__Secure-`.
   - تولید و تنظیم کلیدهای VAPID برای Web Push (اختیاری).
   - در صورت نیاز provider خارجی AI: تنظیم env مربوط به `src/server/ai/config.ts`.
   - اجرای Migrationهای جدید (در این جلسه **migration جدیدی لازم نشد**؛
     چرخه Content Studio روی ستون `status` موجود سوار شد) — در صورت
     نیاز، workflow دستی `aiven-setup` موجود است و طبق محدودیت مأموریت
     **اجرا نشد**.
3. تصمیم درباره ارتقای آینده prisma/drizzle-kit برای پاک‌سازی کامل
   آسیب‌پذیری‌های dev-only (پیشنهاد: در یک جلسه اختصاصی با تست کامل).

## ۱۳. آیا پروژه آماده انتشار است؟

**از نظر کد: بله، مشروط بر ادغام PR #15.** دلایل:
- تمام مسیرهای حیاتی (ثبت‌نام/ورود، یادگیری، آزمون، پروژه، گواهی، وبلاگ،
  جست‌وجو، اعلان، آفلاین) به API و داده واقعی متصل‌اند و تست‌های واحد/یکپارچه
  آن‌ها سبز است؛ E2E واقعی سه‌مرورگری در CI سبز است؛ build تولید بدون DB
  موفق است؛ امنیت سمت سرور و audit برای عملیات حساس برقرار است؛
  migration جدیدی که نیاز به اجرا روی production داشته باشد وجود ندارد.
- **از نظر عملیات: انتشار نیازمند اقدامات دستی بخش ۱۲ است** (ادغام PR،
  envهای production، VAPID اختیاری). طبق محدودیت صریح مأموریت، هیچ Deploy،
  Migration/Seed روی production، یا تغییر Secret انجام **نشد** و نباید
  بدون تصمیم مالک انجام شود.
