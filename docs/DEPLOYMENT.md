# استقرار روی PostgreSQL (Render + Aiven / Supabase)

این سند فقط **مراحل دستی** است. هیچ تغییری روی زیرساخت یا داده production در
جریان مهاجرت انجام نشده و نباید بدون تأیید صریح انجام شود.

## متغیرهای محیطی (ماتریس کامل)

| متغیر | Render | Aiven | الزامی؟ | توضیح |
|---|---|---|---|---|
| `DATABASE_URL` | از سرویس Postgres رندر (Internal URL) | Service URI از کنسول Aiven | ✅ | `postgresql://…`، هرگز commit نشود |
| `DB_DRIVER` | `postgres` | `postgres` | ✅ | درایور را صریح کنید |
| `AUTH_SECRET` | `openssl rand -base64 32` | — | ✅ | امضای session |
| `NEXTAUTH_SECRET` | همان مقدار `AUTH_SECRET` | — | ✅ | سازگاری ابزارهای قدیمی |
| `AUTH_URL` | `https://<app>.onrender.com` | — | ✅ | باید https باشد تا کوکی `__Secure` فعال شود |
| `DB_SSL` / `DB_SSL_CA` | معمولاً لازم نیست | `sslmode=require` در URL یا `DB_SSL_CA` = محتوای `ca.pem` | ⛔/✅ | Aiven TLS اجباری است |
| `DB_AUTO_MIGRATE` | `false` | `false` | ✅ | migration در pre-deploy اجرا می‌شود |
| `DB_AUTO_SEED` | `true` | `true` | ➖ | فقط محتوا را upsert می‌کند |
| `DB_FILE` | — | — | ➖ | فقط برای SQLite/import |

## Aiven — مراحل دستی

1. **ساخت سرویس** (کنسول Aiven یا CLI):
   ```bash
   avn service create codenova-pg --service-type pg --plan startup-4 \
     --cloud google-europe-west1
   avn service wait codenova-pg
   ```
   (نام/پلن/ریجن را با نیاز خود تطبیق دهید.)
2. **گرفتن URI**: در کنسول → سرویس → *Overview* → **Service URI**. شکل آن:
   `postgresql://avnadmin:<password>@<service>-<project>.aivencloud.com:<port>/defaultdb?sslmode=require`
3. **TLS**: Aiven از گواهی داخلی استفاده می‌کند. دو گزینه:
   - ساده: `?sslmode=require` (رمزنگاری بدون اعتبارسنجی زنجیره) که پیش‌فرض
     کلاینت همین است.
   - سخت‌گیرانه: فایل `ca.pem` را از کنسول دانلود کنید و **محتوای متنی** آن را
     در `DB_SSL_CA` بگذارید (متغیر محیطی، نه فایل commit‌شده) و
     `DB_SSL_REJECT_UNAUTHORIZED=true`.
4. **Allowlist**: Aiven می‌تواند IP allowlist داشته باشد. IP خروجی سرویس
   Render (Static Outbound IP در پلن‌های paid) را اضافه کنید یا برای شروع از
   اتصال عمومی با TLS استفاده کنید.
5. **Connection pooling**: اگر از PgBouncer Aiven استفاده می‌کنید، حالت
   transaction را انتخاب کنید و مطمئن شوید migration‌ها روی اتصال مستقیم
   (بدون pooler) اجرا می‌شوند.
6. **هیچ‌گاه** migration/seed را روی سرویس production بدون تأیید صریح اجرا
   نکنید. ابتدا یک سرویس staging بسازید و مراحل ۲ تا ۵ سند
   `MIGRATION_SQLITE_TO_POSTGRES.md` را همان‌جا تمرین کنید.

## Render — مراحل دستی

1. **ساخت دیتابیس**: New → PostgreSQL → نسخه/ریجن نزدیک به سرویس وب.
2. **URI را بردارید**:
   - برای سرویس وب در همان ریجن: *Internal Database URL*
     (`postgresql://user:pass@dpg-xxxx-a/dbname`) — سریع‌تر و بدون ترافیک بیرونی.
   - برای اتصال از بیرون (مثلاً اجرای migration از سیستم خودتان):
     *External Database URL*.
3. **سرویس وب (Web Service)**:
   - Build command: `npm ci && npm run build`
   - Start command: `npm run start`
   - **Pre-Deploy Command**: `npm run db:migrate` ← migrationها قبل از بالا
     آمدن نسخه جدید اعمال می‌شوند (idempotent).
   - Health Check Path: `/api/health`
   - Env vars: طبق جدول بالا (`DB_AUTO_MIGRATE=false`).
4. **اولین seed محتوا**: یا `DB_AUTO_SEED=true` (پیش‌فرض) بگذارید تا اولین
   درخواست محتوا را upsert کند، یا یک بار در Shell سرویس
   `npm run db:seed` اجرا کنید.
5. **بعد از دیپلوی**:
   ```bash
   curl -s https://<app>.onrender.com/api/health | jq
   # انتظار: ok=true، driver=postgres، courses=10، migrationsApplied>=1
   ```
6. **مهم**: `drizzle-pg/` باید در artifact دیپلوی وجود داشته باشد. اگر از
   `output: "standalone"` استفاده می‌کنید، پوشه `drizzle-pg/` را به‌صورت
   دستی در image کپی کنید، وگرنه `npm run db:migrate` با خطای «migrations
   folder not found» متوقف می‌شود.

## Supabase — نکته کوتاه

- Direct connection (`db.<ref>.supabase.co:5432`) برای migration.
- Pooler (`aws-0-<region>.pooler.supabase.com:6543`) برای ترافیک اپ در صورت
  نیاز؛ در این حالت `?sslmode=require` را حفظ کنید.
- رمز دیتابیس را در Supabase → Settings → Database بازنشانی/کپی کنید و در
  secret store میزبان بگذارید.

## چک‌لیست سوئیچ (بدون merge و بدون deploy در این جریان)

- [ ] سرویس PostgreSQL آماده و URI در secret store
- [ ] `npm run db:migrate` موفق روی مقصد
- [ ] `npm run db:seed` موفق (courses=10 / lessons=82 / exercises=164)
- [ ] `npm run db:import -- --dry-run` بررسی‌شده
- [ ] `npm run db:import -- --apply --mode=replace` (یا merge) با
      `verification.ok=true`
- [ ] ورود یک کاربر قدیمی + دیدن پیشرفت قبلی
- [ ] `/api/health` روی مقصد = 200
- [ ] rollback plan (برگشت `DB_DRIVER=sqlite`) تست‌شده
