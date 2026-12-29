# راه‌اندازی Production روی Render Free — workflow دستی `production-setup`

سرویس Render Free، Shell/SSH و One-off Job ندارد؛ پس دستورات یک‌بارهٔ
دیتابیس (migration) و ساخت حساب Super Admin را نمی‌توان از داخل Render اجرا
کرد. راه‌حل این مخزن، یک GitHub Actions workflow دستی به نام
**`production-setup`** است (فایل: `.github/workflows/production-setup.yml`) که
با دسترسی اینترنتی GitHub-hosted runner به همان دیتابیس Production وصل
می‌شود. هیچ سرویس جدیدی در Render ساخته نمی‌شود و هیچ کدی روی سرویس در حال
اجرا تغییر نمی‌کند.

> این workflow را merge کردن **خودش هیچ کاری روی دیتابیس انجام نمی‌دهد**.
> فقط وقتی یک انسان آن را دستی از تب Actions اجرا کند (+ فقط روی `main`).

> روی Render نیازی به اجرای دستی `db:migrate` نیست: استارت سرویس
> (`npm run start` → `prestart`) خودش migration را اعمال و schema را تأیید می‌کند.
> این workflow برای bootstrap اولیه و ساخت Super Admin است.

## گام‌های workflow به ترتیب

1. `npm ci` — نصب دقیق وابستگی‌ها از lockfile.
2. **بررسی وجود Secretها** — اگر هر کدام از چهار Secret لازم نباشد، اجرا با
   پیام خطایی که فقط **نام** Secret غایب را می‌گوید متوقف می‌شود (مقدار هیچ
   Secretی چاپ نمی‌شود).
3. `npm run db:migrate` — اعمال migrationهای commit‌شده در `drizzle-pg/`
   (idempotent؛ جدول `drizzle.__drizzle_migrations` جلوی اجرای دوباره را
   می‌گیرد).
4. `npm run db:verify` — بررسی فقط‌خواندنی سلامت schema: آخرین migration،
   ۴۲ جدول (شامل ۱۴ جدول NovaVerse)، قابل‌کوئری بودن `novaverse_profiles`،
   ایندکس‌ها و constraintهای کلیدی، و سالم بودن جدول‌های قدیمی.
5. `npm run db:status` — بررسی فقط‌خواندنی: reachable + همان گزارش کامل schema.
   اگر migration ناقص باشد اینجا خطا می‌دهد و provisioning اجرا نمی‌شود.
6. `npm run admin:provision` — ساخت (یا اعتبارسنجی idempotent) حساب
   Super Admin از روی Secretها؛ رمز اولیه فقط به‌صورت bcrypt hash ذخیره
   می‌شود و حساب بلافاصله قابل استفاده است (هیچ اجبار تغییر رمزی وجود
   ندارد).

اگر هر مرحله خطا بدهد، مراحل بعدی اجرا نمی‌شوند. دو اجرای هم‌زمان با
`concurrency group` صف می‌شوند و اجرای در حال انجام هرگز وسط migration لغو
نمی‌شود (`cancel-in-progress: false`).

## چیزی که این workflow هرگز انجام نمی‌دهد

- **Seed ندارد** — محتوای دوره‌ها را دست نمی‌زند (seed مسیر جدا دارد، ببینید
  `docs/DEPLOYMENT.md` بخش ۳).
- هیچ داده‌ای حذف یا overwrite نمی‌شود؛ حساب عادی ارتقا داده نمی‌شود (اگر
  `ADMIN_EMAIL` متعلق به حساب عادیِ ثبت‌شده باشد، provisioning با خطا متوقف
  می‌شود).
- هیچ Secret یا بخش محرمانه‌ای از URL اتصال در لاگ‌ها چاپ نمی‌شود؛ خروجی
  نهایی فقط وضعیت مراحل و خط خلاصهٔ provisioning است (status، شناسهٔ کاربری،
  username و email — بدون هیچ رمز یا هش رمز).
- روی `push` یا `pull_request` خودکار اجرا نمی‌شود؛ فقط `workflow_dispatch`.

## تنظیم Secretها (فقط یک بار)

در GitHub: **Settings → Secrets and variables → Actions → New repository
secret** و این چهار Secret را بسازید:

| Secret | مقدار |
| --- | --- |
| `PRODUCTION_DATABASE_URL` | همان URI دیتابیس Production که روی Render هم در `DATABASE_URL` ست شده (Aiven Service URI، بدون هیچ پارامتر `sslmode=…`) |
| `ADMIN_USERNAME` | نام کاربری ورود سوپر ادمین (همان مقداری که در env سرور Render هم ست می‌کنید) |
| `ADMIN_EMAIL` | ایمیل اختصاصی مدیریت (ورود با ایمیل هم با همین ایمیل ممکن است) |
| `ADMIN_INITIAL_PASSWORD` | رمز اولیهٔ ساخت حساب؛ توصیه می‌شود مدیر بعد از اولین ورود خودش آن را از صفحهٔ «تغییر رمز عبور» عوض کند |

اختیاری: `DB_SSL_CA` — متن کامل گواهی CA پرووایدر (مثلاً ca.pem ایربن) فقط
اگر اتصال با خطای تأیید گواهی fail شد. تأیید گواهی در این workflow هرگز
خاموش نمی‌شود.

نکته‌ها:

- Secretها را هرگز داخل کد، PR، ایشو یا shell history قرار ندهید؛ فقط در
  همین بخش GitHub (و env سرور Render برای runtime برنامه).
- مقدارها بعد از ذخیره در GitHub قابل مشاهده نیستند و در لاگ‌ها mask
  می‌شوند؛ با این حال workflow طوری نوشته شده که اصلاً آن‌ها را چاپ نکند.

## اجرای دستی

1. مطمئن شوید این PR روی `main` merge شده است (GitHub گزینهٔ «Run workflow»
   را فقط برای workflowهایی نشان می‌دهد که روی شاخهٔ پیش‌فرض باشند).
2. در GitHub به تب **Actions** بروید و workflow ‏**production-setup** را
   انتخاب کنید.
3. دکمهٔ **Run workflow** → شاخهٔ **main** (جای دیگر خطای «skip» می‌دهد؛
   گارد workflow فقط `refs/heads/main` را اجرا می‌کند) → **Run workflow**.
   هیچ input لازم نیست.
4. در لاگ اجرا باید به ترتیب ببینید: `Required secrets are present.` →
   `[db:migrate] all pending migrations applied` →
   `[db:status]` با `reachable: yes` و `schema migrated: yes` →
   `[provision-admin] Super Admin ready: status=created|existing user_id=… …`.
5. خلاصهٔ نهایی در بالای خروجی Actions (Step Summary) هم نمایش داده می‌شود.

## بعد از موفقیت: اولین ورود

1. به صفحهٔ ورود بروید؛ فیلد اول «نام کاربری یا ایمیل» است.
2. با `ADMIN_USERNAME` (یا `ADMIN_EMAIL`) و رمز اولیه وارد شوید — مستقیم
   وارد داشبورد می‌شوید؛ هیچ هدایت اجباری به «تغییر رمز عبور» وجود ندارد.
3. لینک **«پنل مدیریت»** در نوبار (دسکتاپ و موبایل) ظاهر می‌شود و تا خروج
   باقی می‌ماند.
4. توصیهٔ امنیتی: هر وقت خواستی، از صفحهٔ «تغییر رمز عبور» (`/change-password`)
   رمز را داوطلبانه عوض کن (حداقل ۸ نویسه، متفاوت از رمز فعلی)؛ نشستت فعال
   می‌ماند.

## اجرای دوباره امن است

- `db:migrate` اجرای دوباره را رد می‌کند (migration تکراری اعمال نمی‌شود).
- `admin:provision` اگر حساب قبلاً ساخته شده باشد فقط نقش `super_admin` را
  دوباره تضمین می‌کند؛ رمز ذخیره‌شده هرگز دست‌کاری یا ریست نمی‌شود (رمز
  فعلی مدیر دقیقاً همان می‌ماند).

## عیب‌یابی سریع

| پیام | علت محتمل | کار درست |
| --- | --- | --- |
| `Repository secret … is not set` | Secret در GitHub ساخته نشده | از بخش Secrets اضافه‌اش کنید و workflow را دوباره دستی اجرا کنید |
| `certificate verify failed` | CA پرووایدر باید pin شود | Secret اختیاری `DB_SSL_CA` را با متن ca.pem پرووایدر بسازید |
| `reachable: no` در db:status | URI اشتباه یا دسترسی شبکه/migration | URI را با مقدار Render مقایسه کنید؛ provisioning اجرا نشده است، کاری از دست نرفته |
| provisioning: ایمیل متعلق به حساب عادی است | همان ایمیل قبلاً ثبت‌نام عادی شده | ایمیل اختصاصی دیگری انتخاب کنید (ارتقای خودکار عمداً ممنوع است) |
| workflow در لیست نیست | فایل workflow هنوز روی `main` نیست | بعد از merge شدن PR مربوطه دوباره تب Actions را ببینید |

## مسیر جایگزین روی ماشین شخصی

اگر به دیتابیس دسترسی shell دارید، همان سه دستور بدون این workflow هم
ممکن‌اند (ببینید `docs/DEPLOYMENT.md` بخش ۳) — ولی روی Render Free معمولاً
workflow بالا مسیر اصلی است.
