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

## ۳) migration و seed دستی (الزامی — Render Free)

Render Free این امکانات را **ندارد**: Pre-Deploy Command، Shell/SSH روی سرویس،
و Job زمان‌بندی‌شده. پس migration و seed را قبل/بعد از دیپلوی، از ماشین خودتان
(یا هر محیط اجرایی که به Aiven دسترسی دارد) انجام دهید:

```bash
# روی ماشین خودتان، در ریشه مخزن — credential را در shell history نگه ندارید
export DATABASE_URL="postgresql://avnadmin:…@<svc>-<proj>.a.aivencloud.com:<port>/defaultdb"
export DB_DRIVER=postgres
export DB_SSL=true
export DB_SSL_CA="$(cat ~/aiven-ca.pem)"
export DB_SSL_REJECT_UNAUTHORIZED=true
export DB_POOL_MAX=5

npm ci
npm run db:migrate     # migrationها (idempotent) — 0000_init و 0001_client_key
npm run db:seed        # upsert محتوای ۱۰ دوره / ۸۲ درس / ۱۶۴ تمرین (idempotent)
npm run db:status      # read-only: reachable / schema migrated / تعداد دوره
```

قواعد ایمنی این اسکریپت‌ها:

- `.env` فقط برای متغیرهای **غایب** خوانده می‌شود؛ مقدارهای محیط (secret store)
  هرگز بازنویسی نمی‌شوند.
- اگر `DATABASE_URL` نباشد و درایور به‌صورت خودکار روی **PGlite** بیفتد،
  `db:migrate` / `db:seed` **خطا می‌دهند** و کاری انجام نمی‌دهند (مگر اینکه
  صریحاً `DB_DRIVER=pglite` را انتخاب کنید).
- `db:status` هرگز migrate/seed نمی‌کند؛ فقط `SELECT` می‌زند.
- در production، نبودِ `DATABASE_URL` خطاست و به دیتابیس موقت fallback نمی‌شود.

> مسیر پیشنهادی بدون Shell روی Render Free: workflow دستی
> **`production-setup`** (فقط از `main`، فقط از تب Actions) همین migration و
> status و ساخت Super Admin را بدون seed اجرا می‌کند — مراحل دقیق تنظیم
> Secretها و اجرا در [PRODUCTION_SETUP.md](PRODUCTION_SETUP.md).

## ۴) تنظیم سرویس Render (بدون ساخت دیتابیس Render)

1. سرویس وب موجود: Build `npm ci && npm run build`، Start `npm run start`.
2. Health Check Path: `/api/health` (public body فقط `ok` / `reachable` دارد؛
   200 = دیتابیس در دسترس **و** schema مهاجرت‌شده، 503 در غیر این صورت).
3. Environment → متغیرهای بخش ۱ را وارد کنید (`DATABASE_URL` شامل رمز، پس فقط در
   secret store). Pre-Deploy Command **نمی‌گذاریم** (در Free موجود نیست).
4. در پلن Free سرویس بعد از بی‌کاری sleep می‌شود؛ اولین درخواست سرد است و
   `/api/health` هم دوباره دیتابیس را probe می‌کند.
5. بعد از دیپلوی:

```bash
curl -s https://<app>.onrender.com/api/health
# {"ok":true,"service":"codenova","reachable":true,"latencyMs":..,"checkedAt":".."}
```

اگر `ok:false` ولی `reachable:true` بود، یعنی schema مهاجرت نشده → بخش ۳ را اجرا
کنید (لاگ سرویس جزئیات کامل خطا را دارد؛ در پاسخ HTTP نمی‌آید).

## ۵) نکات استقرار

- پوشه `drizzle-pg/` باید در artifact سرویس وجود داشته باشد؛ با
  `output: "standalone"` آن را دستی کپی کنید، وگرنه `db:migrate` خطای
  «migrations folder not found» می‌دهد.
- بعد از هر تغییر اسکیما: `npm run db:generate` (تولید migration جدید) →
  کامیت → سپس `npm run db:migrate` روی Aiven.
- هیچ‌گاه migrationهای اعمال‌شده (`drizzle-pg/0000_init.sql`,
  `0001_quiz_attempts_client_key_per_user.sql`) را ویرایش نکنید؛ تغییر جدید =
  فایل migration جدید.

## ۶) چک‌لیست سوئیچ

- [ ] `DATABASE_URL` + `DB_DRIVER=postgres` + `DB_SSL*` در secret store
- [ ] `npm run db:migrate` موفق (چاپ `all pending migrations applied`)
- [ ] `npm run db:seed` موفق (`10 courses, 82 lessons, 164 exercises`)
- [ ] `npm run db:status` → `reachable: yes`, `schema migrated: yes`, `courses seeded: 10`
- [ ] `/api/health` روی Render = 200 با `ok:true`
- [ ] ورود یک کاربر واقعی + مشاهده پیشرفت قبلی
- [ ] (اختیاری) import داده SQLite فقط با تأیید صریح و پس از backup
