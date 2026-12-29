# استقرار روی PostgreSQL — Aiven (ams) + Render Free

> **وضعیت زیرساخت:** دیتابیس PostgreSQL مورد استفاده **از قبل ساخته شده است**:
> سرویس **Aiven PostgreSQL Free در منطقه Amsterdam (`ams`)**.
> بنابراین:
> - سرویس دیتابیس جدیدی نسازید،
> - دیتابیس Render نسازید،
> - پلن Aiven را ارتقا ندهید (Free کافی است؛ `DB_POOL_MAX=5` برای همین تنظیم شده).
>
> این سند فقط مراحل دستی است. هیچ‌کدام از این کارها در جریان توسعه اجرا نشده و
> هیچ credential ای در مخزن نیست.

## ۱) متغیرهای پشتیبانی‌شده (فقط همین‌ها)

| متغیر | مقدار پیشنهادی | توضیح |
|---|---|---|
| `DATABASE_URL` | Service URI از کنسول Aiven | `postgresql://avnadmin:…@<svc>-<proj>.a.aivencloud.com:<port>/defaultdb` — **بدون** پارامتر `sslmode` |
| `DB_DRIVER` | `postgres` | درایور را صریح کنید |
| `DB_AUTO_MIGRATE` | `false` | migration با دستور دستی انجام می‌شود |
| `DB_AUTO_SEED` | `false` | seed هم دستی؛ درخواست عادی اپ هرگز seed نمی‌کند |
| `DB_SSL` | `true` | Aiven TLS اجباری دارد |
| `DB_SSL_CA` | محتوای فایل `ca.pem` | پین کردن CA اختصاصی Aiven (توصیه‌شده) |
| `DB_SSL_REJECT_UNAUTHORIZED` | `true` | فقط با `false` (صریح) اعتبارسنجی گواهی خاموش می‌شود |
| `DB_POOL_MAX` | `5` | محدودیت اتصال پلن Free |

متغیرهای اپ که ربطی به دیتابیس ندارند و قبلاً هم بودند: `AUTH_SECRET`,
`NEXTAUTH_SECRET`, `AUTH_URL`.

نکته‌های مهم:

- پارامترهای TLS در URL (`sslmode`, `sslrootcert`, …) **حذف** می‌شوند و نمی‌توانند
  تنظیمات TLS را override کنند. TLS فقط با سه متغیر `DB_SSL` / `DB_SSL_CA` /
  `DB_SSL_REJECT_UNAUTHORIZED` کنترل می‌شود.
- اعتبارسنجی گواهی به‌صورت پیش‌فرض **روشن** است؛ خاموش کردن آن فقط با مقدار دقیق
  `DB_SSL_REJECT_UNAUTHORIZED=false` ممکن است.
- `PGSSLMODE` یا هر متغیر SSL دیگری پشتیبانی نمی‌شود.

## ۲) گرفتن اطلاعات از Aiven (بدون ساخت سرویس جدید)

1. کنسول Aiven → سرویس PostgreSQL موجود در `ams` → *Overview* → **Service URI**.
2. مسیر *CA certificate* همان صفحه: فایل `ca.pem` را دانلود کنید و **محتوای
   متنی** آن را در `DB_SSL_CA` بگذارید (در secret store میزبان؛ هرگز در مخزن).
3. اگر سرویس IP allowlist دارد: IP خروجی Render (Static Outbound IP در پلن‌های
   paid) یا IP ماشینی که migration را اجرا می‌کند اضافه شود. برای اتصال از سیستم
   خودتان، IP فعلی خود را موقتاً مجاز کنید و بعد بردارید.
4. محدودیت‌های Free: تعداد اتصال کم، بکاپ محدود، بدون SLA. `DB_POOL_MAX=5` را
   تغییر ندهید مگر لازم شد.

## ۳) migration خودکار هنگام استارت (startup gate)

**از این پس migration دستی لازم نیست.** دستور `npm run start` (همان Start Command
سرویس روی Render) قبل از بالا آمدن Next.js یک gate اجرا می‌کند:

```
npm run start
  └─ prestart: tsx scripts/prestart.ts
       1) npm run db:migrate   ← migrationهای Drizzle که هنوز اعمال نشده‌اند
       2) npm run db:verify    ← بررسی read-only سلامت schema
       3) node scripts/copy-fonts.mjs
  └─ next start
```

قواعد این gate:

- اگر دیتابیس در دسترس نباشد، migration شکست بخورد، یا schema ناقص باشد،
  فرآیند با **exit code ≠ 0** متوقف می‌شود و **Next.js هرگز start نمی‌شود**؛ در لاگ
  Render یک بلوک `STARTUP ABORTED` با دلیل دقیق و دستور رفع مشکل چاپ می‌شود.
- migrationها با همان سیستم رسمی Drizzle (`db:migrate` → `drizzle-pg/` + جدول
  `drizzle.__drizzle_migrations`) اعمال می‌شوند؛ هیچ `drizzle-kit push`، هیچ
  `CREATE TABLE` دستی و هیچ seed در مسیر استارت وجود ندارد.
- اجرای مکرر بی‌خطر است (idempotent): migration اعمال‌شده دوباره اجرا نمی‌شود و
  `db:verify` فقط `SELECT` می‌زند.
- همزمانی: چند instance یا restart هم‌زمان با **advisory lock** پستگرس
  (کلید `6842117`) سریال می‌شوند؛ بقیه منتظر می‌مانند و بعد از گرفتن قفل وضعیت را
  دوباره بررسی می‌کنند. در همین پروسه هم single-flight است.
- حتی با `DB_AUTO_MIGRATE=false` (مقدار production) این migration **انجام
  می‌شود**؛ آن متغیر فقط migration خودکار «هنگام اتصال تنبل در request» را کنترل
  می‌کند، نه gate استارت.
- با `DB_DRIVER=sqlite` مرحله‌های دیتابیس رد می‌شوند و فقط فونت کپی می‌شود.

### متغیرهای مربوطه

| متغیر | پیش‌فرض | کاربرد |
| --- | --- | --- |
| `DB_MIGRATION_LOCK_TIMEOUT_MS` | `180000` | حداکثر انتظار برای advisory lock قبل از abort |
| `DB_STARTUP_STEP_TIMEOUT_MS` | `300000` | حداکثر زمان هر مرحله (`db:migrate` / `db:verify`) |
| `DB_CONNECT_TIMEOUT_MS` | `10000` | timeout اتصال اولیه به پستگرس |

### اگر استارت با `STARTUP ABORTED` متوقف شد

1. متن بلوک `STARTUP ABORTED` را بخوانید؛ همان‌جا نوشته است کدام مرحله و چرا.
2. `npm run db:status` (read-only) گزارش کامل ساختار را چاپ می‌کند و نام دقیق
   ساختار غایب را نشان می‌دهد.
3. مشکلات رایج:
   - *database unreachable* → `DATABASE_URL` / `DB_SSL*` / allowlist در Aiven.
   - *migration failed* → خطای SQL در لاگ؛ هرگز با `drizzle-kit push` یا
     `CREATE TABLE` دستی «حل» نکنید.
   - *schema verification failed* → فهرست `missing:` می‌گوید چه چیزی غایب است.
4. دیتابیس نیمه‌مهاجرت‌شده (مثلاً 0010 در journal ثبت شده ولی جدولی وجود ندارد):
   gate هرگز به‌صورت مخرب retry نمی‌کند. تشخیص با `npm run db:status`، سپس
   بازیابی فقط با تأیید صریح و پس از backup — الگوی دقیق در
   `tests/startup-migrations.test.ts` (تست «missing table detection»).

### دستورهای دستی (برای عیب‌یابی یا seed محتوا)

```bash
export DATABASE_URL="postgresql://avnadmin:…@<svc>-<proj>.a.aivencloud.com:<port>/defaultdb"
export DB_DRIVER=postgres DB_SSL=true DB_POOL_MAX=5
export DB_SSL_CA="$(cat ~/aiven-ca.pem)" DB_SSL_REJECT_UNAUTHORIZED=true

npm run db:migrate     # همان کاری که gate انجام می‌دهد (idempotent)
npm run db:verify      # read-only: journal + 42 جدول + novaverse_profiles + ایندکس‌ها
npm run db:status      # read-only: reachable + گزارش کامل schema + تعداد دوره
npm run db:seed        # فقط برای محتوای دوره‌ها (idempotent، خارج از استارت)
```

قواعد ایمنی این اسکریپت‌ها:

- `.env` فقط برای متغیرهای **غایب** خوانده می‌شود؛ مقدارهای محیط (secret store)
  هرگز بازنویسی نمی‌شوند.
- اگر `DATABASE_URL` نباشد و درایور به‌صورت خودکار روی **PGlite** بیفتد،
  `db:migrate` / `db:seed` **خطا می‌دهند** و کاری انجام نمی‌دهند (مگر اینکه
  صریحاً `DB_DRIVER=pglite` را انتخاب کنید).
- `db:status` و `db:verify` هرگز migrate/seed نمی‌کنند؛ فقط `SELECT` می‌زنند.
- در production، نبودِ `DATABASE_URL` خطاست و به دیتابیس موقت fallback نمی‌شود.

> workflow دستی **`production-setup`** (فقط از `main`) علاوه بر `db:migrate`،
> `db:verify` و `db:status` را هم اجرا می‌کند و بعد Super Admin را می‌سازد —
> بدون seed. مراحل در [PRODUCTION_SETUP.md](PRODUCTION_SETUP.md).

## ۴) تنظیم سرویس Render (بدون ساخت دیتابیس Render)

1. سرویس وب موجود: Build `npm ci && npm run build`، Start `npm run start`.
   Start Command را تغییر ندهید: `prestart` به‌صورت خودکار migration/verify را
   قبل از `next start` اجرا می‌کند.
2. Health Check Path: `/api/health` (public body فقط `ok` / `reachable` دارد؛
   200 = دیتابیس در دسترس **و** schema مهاجرت‌شده، 503 در غیر این صورت).
3. Environment → متغیرهای بخش ۱ را وارد کنید (`DATABASE_URL` شامل رمز، پس فقط در
   secret store). Pre-Deploy Command **نمی‌گذاریم** (در Free موجود نیست) — نیازی هم
   نیست، چون gate استارت همین کار را می‌کند.
4. Runtime روی Render = **Node 22** (`.nvmrc` = `22`، `package.json` → `engines`،
   و CI با `node-version: 22`). نسخه‌های دیگر پشتیبانی نمی‌شوند.
5. در پلن Free سرویس بعد از بی‌کاری sleep می‌شود؛ اولین درخواست سرد است و
   `/api/health` هم دوباره دیتابیس را probe می‌کند.
6. بعد از دیپلوی:

```bash
curl -s https://<app>.onrender.com/api/health
# {"ok":true,"service":"codenova","reachable":true,"latencyMs":..,"checkedAt":".."}
```

اگر `ok:false` بود، سرویس احتمالاً اصلاً بالا نیامده (لاگ Render بلوک
`STARTUP ABORTED` را دارد) یا دیتابیس در دسترس نیست. `npm run db:status` را در
محیطی با دسترسی به دیتابیس اجرا کنید؛ پاسخ HTTP هرگز جزئیات داخلی را لو نمی‌دهد.

## ۵) نکات استقرار

- پوشه `drizzle-pg/` باید در artifact سرویس وجود داشته باشد؛ با
  `output: "standalone"` آن را دستی کپی کنید، وگرنه `db:migrate` خطای
  «migrations folder not found» می‌دهد.
- migrationهای جدید در اولین استارت بعد از دیپلوی خودکار اعمال می‌شوند؛ اگر
  شکست بخورند سرویس بالا نمی‌آید (fail-fast) نه اینکه با `42P01` سرو شود.
- بعد از هر تغییر اسکیما: `npm run db:generate` (تولید migration جدید) →
  کامیت → سپس `npm run db:migrate` روی Aiven.
- هیچ‌گاه migrationهای اعمال‌شده (`drizzle-pg/0000_init.sql`,
  `0001_quiz_attempts_client_key_per_user.sql`) را ویرایش نکنید؛ تغییر جدید =
  فایل migration جدید.

## ۶) چک‌لیست سوئیچ

- [ ] `DATABASE_URL` + `DB_DRIVER=postgres` + `DB_SSL*` در secret store
- [ ] لاگ استارت: `1/3 db:migrate` → `2/3 db:verify` → `3/3 copy-fonts` →
      `database ready — handing over to next start` و سپس `Ready in`
- [ ] `npm run db:verify` → `schema verification: PASSED` (42 جدول، 14 جدول NovaVerse)
- [ ] `npm run db:seed` (فقط محتوا) موفق (`10 courses, 82 lessons, 164 exercises`)
- [ ] `npm run db:status` → `reachable: yes` و همان گزارش `PASSED`
- [ ] `/api/health` روی Render = 200 با `ok:true`
- [ ] ورود یک کاربر واقعی + مشاهده پیشرفت قبلی
- [ ] (اختیاری) import داده SQLite فقط با تأیید صریح و پس از backup
