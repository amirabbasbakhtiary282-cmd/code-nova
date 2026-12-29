# SECURITY

## رفع آسیب‌پذیری وابستگی‌ها (جلسه نهایی 2026-12-29)
- `npm audit` در شروع جلسه **۱۲ مورد** (۵ high، ۷ moderate) گزارش کرد. با
  override هدفمند در `package.json` (بدون ارتقای کورکورانه):
  - `postcss-selector-parser` 6.1.5 → **7.2.1** (رفع DoS کوادراتیک، GHSA-67xj-gfww-g738)
  - `mysql2` → **3.27.0** (رفع SQL injection در حالت NO_BACKSLASH_ESCAPES،
    GHSA-f763-mv98-7rv9؛ این وابستگی فقط از مسیر مرجع Prisma/MariaDB می‌آید
    و در runtime اصلاً import نمی‌شود)
  - `dompurify` 3.4.17 → **3.5.2** (رفع دور‌زدن SAFE_FOR_TEMPLATES؛ transitive
    از `monaco-editor`)
  - نتیجه: **۷ مورد باقی‌مانده، همگی dev-only** (زنجیره‌ی کانفیگ مرجع prisma/
    `@prisma/config`/`effect` و ابزار `drizzle-kit`/`esbuild`). هیچ‌کدام در
    bundle runtime قرار نمی‌گیرند؛ ارتقای prisma به 8.x چون breaking و فقط
    مرجع است، عمداً انجام نشد (مستند در `FINAL_READINESS_AUDIT.md`).
- چرخه انتشار Content Studio اکنون state-machine سمت سرور است: گذار نامجاز
  (مثل انتشار مستقیم پیش‌نویس) در تراکنش repository رد می‌شود؛ تفکیک مجوز
  نویسنده (`admin:content:manage`) و بازبین (`admin:content:review`) در
  `src/server/authz/permissions.ts` و هر گذار با audit ثبت می‌شود.
- صفحات خطای استاندارد (`src/app/error.tsx`, `global-error.tsx`) فقط `digest`
  امن را نمایش می‌دهند و هیچ جزئیات داخلی/stack را به کاربر افشا نمی‌کنند.

## احراز هویت

- NextAuth (Auth.js) v5 با Credentials provider و session استراتژی JWT.
- رمز عبور با `bcryptjs` (cost=10) هش می‌شود؛ هرگز خام ذخیره/لاگ نمی‌شود.
- `AUTH_SECRET` از محیط خوانده می‌شود (`openssl rand -base64 32`)؛
  هیچ کلید محرمانه‌ای در مخزن commit نشده است (`.env` در `.gitignore`).
- محافظت مسیرها در `src/proxy.ts` (Next 16 proxy): مسیرهای `/dashboard` و
  `/profile` بدون نشست معتبر به `/login?callbackUrl=...` ریدایرکت می‌شوند.
  proxy از کانفیگ edge-safe (`src/auth.config.ts`) استفاده می‌کند و به DB
  دسترسی ندارد.
- اعتبارسنجی ورودی ثبت‌نام سمت سرور (`src/server/services/auth-service.ts`):
  ایمیل یکتا، حداقل طول رمز، نرمال‌سازی.
- نقش‌ها در `user_roles` سمت سرور نگهداری می‌شوند؛ هر بررسی نقش باید در
  لایه service/repository انجام شود، نه UI.
- پنل مدیریت (`/admin` و `/api/admin/*`): proxy فقط حضور نشست را بررسی می‌کند و
  مجوزها در سمت سرور از `user_roles` خوانده می‌شوند (`src/server/authz/session.ts`).
  دسترسی پیش‌فرض رد است؛ ماتریس نقش→مجوز در `src/server/authz/permissions.ts`
  نگاشت می‌شود (deny-by-default): `super_admin` (همه)، `admin` (همه به‌جز
  `admin:settings:manage`/`admin:roles:manage`)، `content_manager`، `writer`،
  `reviewer`، `instructor`، `moderator`، `analyst` — هرکدام کمترین مجوز لازم؛
  نقش ناشناخته هیچ مجوزی ندارد. `/admin` فقط با `admin:access` باز می‌شود و
  هر صفحه/اکشن مجوز خاص خودش را سرور-ساید دوباره بررسی می‌کند. آمار داشبورد
  و گزارش‌ها تجمیعی و بدون PII هستند. جزئیات: `docs/ADMIN.md`.
- اعطای نقش `admin` فقط برای `super_admin` (`admin:roles:manage`) است؛ `super_admin`
  هرگز از پنل قابل اعطا نیست. نقش‌های staff غیر از `admin` با `admin:users:manage`
  از پنل مدیریت کاربران قابل اعطا/لغو هستند (audit الزامی).
- تغییر نقش از رابط عمومی ممنوع است؛ هیچ endpoint عمومی‌ای برای تغییر نقش
  وجود ندارد. تنظیمات سایت (`/admin/settings`) فقط برای super_admin و با audit
  است و secret نمی‌پذیرد.
- **چرخه حیات حساب:** حساب غیرفعال نمی‌تواند وارد شود و هیچ نشست موجودی برای
  صفحه‌ها/APIها/Server Actionهای محافظت‌شده پذیرفته نمی‌شود
  (`src/server/authz/account.ts`): بررسی تازه از DB در هر درخواست.
  - پاسخ ورود برای ایمیل ناشناس، رمز اشتباه و حساب غیرفعال یکسان و غیرقابل‌تمایز است؛
    مقایسه‌ی bcrypt همیشه اجرا می‌شود (بدون نشت زمانی یا محتوایی).
  - غیرفعال‌سازی حساب فقط توسط مدیر مجاز (با مجوز `admin:users:manage`) و با همان
    الگوی تراکنش + `pg_advisory_xact_lock` انجام می‌شود؛ خود‌غیرفعال‌سازی و آخرین
    «مدیر فعال» قابل انجام نیست؛ موفقیت و رد در `audit_logs` ثبت می‌شوند.
  - جزئیات کامل: `docs/ADMIN.md` (مرحله ۳).

## API

- **وبلاگ نووا:** نوشتن پست/لایک/کامنت/فالو/گزارش همه rate-limited per کاربر
  (`src/lib/rate-limit.ts`، `BLOG_POST_LIMIT`/`BLOG_ACTION_LIMIT`) و دو لایه مجوز
  دارند: نشست + مالکیت/نقش. انتشار فقط از مسیر review (writer هرگز خود منتشر نمی‌کند)؛
  `hidden` عمداً مسیر حذف امن است و حذف دائمی وجود ندارد. گزارش‌ها و اعتراض
  (`is_appeal`) با مجوز `admin:blog:moderate` حل می‌شوند. محتوای مارک‌داون با
  ReactMarkdown رندر می‌شود — HTML خام هرگز (`rehype-raw` نصب نشده). کاراکترهای
  یکتای username در `blog_profiles` با CHECK سمت سرویس (`^[a-z0-9_]{3,32}$`) +
  یونیک索引 DB enforce می‌شوند؛ هرگز دوباره استفاده نمی‌شوند. شمارنده‌های like/comment
  در همان تراکنش write نگه‌داری می‌شوند (بدون drift).
- همه endpointهای پیشرفت (`/api/progress*`) نشست را سمت سرور بررسی می‌کنند
  و برای مهمان 401 می‌دهند.
- snapshot ارسالی کلاینت قبل از merge کاملاً sanitize می‌شود
  (`src/server/services/progress-validation.ts`): فقط slugهای معتبر با طول
  محدود، تاریخ ISO معتبر، حداکثر ۵۰۰ درس/تمرین و سقف تعداد روزها.
- routeهای پیشرفت، JSON object و slugهای معتبر را الزام می‌کنند؛ ثبت تکمیل
  تمرین، snapshot کد را می‌خواهد و همان checker ساده سمت سرور دوباره اجرا
  می‌شود (به `passed` سمت کلاینت اعتماد نمی‌شود).
- این checker یک داور آموزشیِ heuristic است؛ کامل، مقاوم در برابر تقلب یا
  جایگزین اجرای ایزوله نیست. Server Actionها و REST routeها از همان checker استفاده می‌کنند.

## NovaVerse (دنیای پیشرفت)

- **اعتماد صفر به کلاینت:** XP، سکه، پاداش مأموریت، مرحلهٔ باس و برندهٔ دوئل همیشه
  سمت سرور بازمحاسبه می‌شوند. بدنهٔ درخواست فقط شناسه دارد؛ هیچ فیلد `passed` یا
  `xp` از مرورگر خوانده نمی‌شود.
- **قفل و نشست:** هر route از `novaverseRoute` عبور می‌کند: فلگ `NOVAVERSE_ENABLED`
  → `getActiveAccount` (حساب غیرفعال حتی با JWT معتبر رد می‌شود) → rate limit
  per-user → بدنهٔ JSON حداکثر ~۲۲۰KB → handler. proxy فقط «کسی وارد شده» را
  اثبات می‌کند؛ مجوز واقعی در هر صفحه/route دوباره بررسی می‌شود.
- **یکتایی و ضدتکرار:** `novaverse_xp_events` روی `(user_id, source, source_key)`
  یونیک است، claim روی `(user_id, quest_key, period_key)`، و achievement/
  inventory/boss_step/league_entry هم کلید طبیعی یکتا دارند؛ تکرار درخواست XP
  اضافه نمی‌سازد.
- **سقف روزانه** (`DAILY_XP_CAP`/`DAILY_COIN_CAP`) داخل همان تراکنش insert اعمال
  می‌شود؛ درخواست هم‌زمان نمی‌تواند از سقف عبور کند.
- **حریم خصوصی:** نام بازیکن دیگر پیش‌فرض `یادگیرنده ناشناس #N` است؛ جدول عمومی
  فقط با opt-in خود کاربر پر می‌شود. جست‌وجوی کاربر «دقیق» است (ایمیل/نام کاربری
  کامل) و هیچ فهرست کاربری افشا نمی‌شود. گزارش تخلف و مسدودسازی بلافاصله
  طرفین را از درخواست دوستی/دوئل جدا می‌کند.
- **اقتصاد ظاهری:** آیتم‌های فروشگاه فقط عنوان/قاب/نشان‌اند؛ هیچ‌کدام XP، هدف
  مأموریت، رتبه یا دسترسی به محتوا را تغییر نمی‌دهد. خرید داخل تراکنش انجام
  می‌شود (کسر فقط با موجودی کافی؛ refund در صورت مالکیت قبلی).
- **Rate limits:** `NOVAVERSE_RATE_LIMITS` (پنجره‌های ۶۰ ثانیه‌ای per-user)؛
  محدودکننده in-process است و در استقرار چندنمونه‌ای باید در reverse proxy هم
  اعمال شود (محدودیت مستندشده).
- جزئیات کامل: `docs/NOVAVERSE.md`.

## آزمایشگاه کد

- اجرای کد در iframe با `sandbox="allow-scripts"` (بدون `allow-same-origin`
  → origin متفاوت و بدون دسترسی به کوکی/storage والد).
- تله‌متری خطا/کنسول فقط با `postMessage` و فیلتر `source === 'codenova-lab'`.
- escape کردن `</script>` و `</style>` در ساخت srcDoc.

## هشدار مهم (بدون تغییر)

sandbox iframe برای آموزش/دمو مناسب است ولی برای اجرای کد کاملاً نامطمئن
کافی نیست. برای production با کاربران واقعی: runner ایزوله (container/process
sandboxing، محدودیت منابع، کنترل شبکه) در فاز بعدی لازم است.

## نکات تکمیلی

- RTL سراسری؛ نواحی کد LTR.
- localStorage فقط پیشرفت و draft کد را نگه می‌دارد (بدون داده حساس).
  پیشرفت مهمان و پیشرفت هر حساب در کلیدهای مجزا ذخیره می‌شوند؛ کلید legacy
  مهمان پس از انتقال موفق به store کاربر پاک می‌شود.
- رمزها/توکن‌ها هرگز به کلاینت ارسال نمی‌شوند؛ session فقط شامل id/نام/ایمیل است.
