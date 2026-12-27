# مهاجرت SQLite → PostgreSQL (runbook)

این سند مراحل دقیق مهاجرت داده و سوئیچ را توضیح می‌دهد. خودِ کد مهاجرت انجام
شده است؛ آنچه می‌ماند اجرای import روی داده واقعی و سوئیچ محیط است.

## وضعیت فعلی مخزن

- اسکیمای PostgreSQL: `src/db/schema.pg.ts` (۱۳ جدول، مطابق ۱:۱ با SQLite)
- migrationها: `drizzle-pg/0000_init.sql` (+ `meta/`)
- repository: `src/server/repositories/postgres.ts`
- انتخاب درایور: `src/server/repositories/index.ts` → `getRepositories()`
- import: `scripts/import-sqlite-to-postgres.ts`
- SQLite و Prisma: **دست‌نخورده** (بدون حذف فایل/پکیج/migration)

## ۱) قبل از شروع: از داده فعلی نسخه پشتیبان بگیر

```bash
# روی ماشینی که فایل SQLite واقعی را دارد
ls -l data/codenova.db          # DB_FILE اگر مقدار دیگری دارد همان را بردار
cp data/codenova.db "backup/codenova-$(date +%Y%m%d-%H%M%S).db"
sqlite3 data/codenova.db ".backup 'backup/codenova-snapshot.db'"   # اگر sqlite3 نصب است
```

اگر فایل `-wal`/`-shm` وجود دارد همان‌ها هم کپی شوند. (توجه: در این جریان
هیچ import ای اجرا نشده است.) اسکریپت import فایل را
**read-only** باز می‌کند و هیچ تغییری روی آن نمی‌دهد، اما نسخه پشتیبان در هر
حال الزامی است.

## ۲) آماده‌سازی مقصد

```bash
cp .env.example .env
# DATABASE_URL را به یک PostgreSQL خالی/آماده (Aiven یا Render یا محلی) ست کنید
npm run db:migrate     # ساخت ۱۳ جدول
npm run db:seed        # درج محتوای دوره/درس/تمرین (idempotent)
npm run db:status      # باید reachable و courses=10 را نشان دهد
```

## ۳) اجرای dry-run (بدون هیچ نوشتنی)

```bash
npm run db:import -- --dry-run
# معادل: tsx scripts/import-sqlite-to-postgres.ts (پیش‌فرض dry-run است)
```

خروجی: تعداد ردیف هر جدول در مبدأ، حالت انتخابی (`replace`/`merge`) و
هشدارها. در این مرحله **هیچ نوشتنی** در PostgreSQL انجام نمی‌شود.

## ۴) اجرای واقعی import

```bash
# اگر جدول‌های کاربری مقصد خالی‌اند (اولین مهاجرت):
npm run db:import -- --apply --mode=replace

# اگر مقصد از قبل داده دارد و می‌خواهید فقط ردیف‌های جدید اضافه شوند:
npm run db:import -- --apply --mode=merge
```

رفتار اسکریپت:

- کل عملیات در **یک تراکنش** است؛ خطای میانی = rollback کامل.
- داده کاربر (رمز هش‌شده، پیشرفت، آزمون، یادداشت، بوکمارک، audit) منتقل
  می‌شود و IDها در حالت `replace` دقیقاً حفظ می‌شوند (سپس sequenceها
  با `setval` جلو می‌روند).
- محتوای دوره/درس/تمرین از SQLite منتقل **نمی‌شود**؛ منبع آن `src/content`
  است و از طریق slug/`course_id` به هم لینک می‌شوند.
- ردیف‌هایی که به محتوای حذف‌شده اشاره می‌کنند در گزارش به‌عنوان orphan
  می‌آیند (با `--strict` خطا می‌شوند).
- در پایان، `--verify` تعداد ردیف‌های مبدأ/مقصد را مقایسه می‌کند و در صورت
  کمبود، exit code غیرصفر می‌دهد.

## ۵) اعتبارسنجی بعد از import

```bash
npm run db:import -- --verify           # مقایسه دوباره
npm run db:status                       # read-only: reachable / schema migrated / courses
curl -s http://localhost:3000/api/health | jq   # {"ok":true,"reachable":true,...}
```

چک‌لیست دستی (با یک حساب واقعی که قبلاً در SQLite وجود داشت):

1. ورود با همان ایمیل/رمز قبلی انجام می‌شود (هش bcrypt عیناً منتقل شده است).
2. `/dashboard` همان درس‌های تکمیل‌شده و streak قبلی را نشان می‌دهد.
3. یک آزمون جدید ثبت می‌شود و در تاریخچه دیده می‌شود.
4. یادداشت و بوکمارک قبلی نمایش داده می‌شود.
5. ثبت‌نام یک کاربر جدید کار می‌کند و ردیف `audit_logs` با
   `user.register` ایجاد می‌شود.

## ۶) سوئیچ محیط

```bash
# مقصد واقعی
DATABASE_URL="postgresql://…"      # Aiven (ams)
DB_DRIVER="postgres"
DB_AUTO_MIGRATE="false"            # migration دستی/استقرار انجام می‌شود
DB_AUTO_SEED="false"               # seed فقط با `npm run db:seed`
DB_SSL="true"                      # Aiven TLS
DB_SSL_CA="<ca.pem>"               # پین کردن CA
DB_SSL_REJECT_UNAUTHORIZED="true"  # اعتبارسنجی روشن
DB_POOL_MAX="5"
```

سپس سرویس را ری‌استارت کنید و `/api/health` را ببینید.

## ۷) Rollback (اگر لازم شد)

- کد: سوئیچ `DB_DRIVER=sqlite` + `DB_FILE` به فایل قدیمی. مسیر SQLite حذف
  نشده و تست رگرسیون هم دارد (`tests/repositories.legacy-sqlite.test.ts`).
- داده: فایل SQLite دست‌نخورده است؛ هیچ‌گاه توسط import نوشته نمی‌شود.
- پس از بازگشت به SQLite، تغییرات دوره PostgreSQL به‌صورت خودکار برنمی‌گردند؛
  در صورت نیاز `--mode=merge` را از سمت PostgreSQL به SQLite دستی اجرا کنید
  (اسکریپت یک‌طرفه است).

## ۸) پاک‌سازی (فقط بعد از تأیید نهایی)

فایل‌های SQLite، `drizzle/` و پکیج `better-sqlite3` **در این تغییر حذف
نشده‌اند**. حذف آن‌ها یک تصمیم جداگانه و بعد از دوره پایدارسازی است.

## نکات ایمنی

- در import هرگز رمز خام وجود ندارد (فقط `password_hash`).
- هیچ اسکریپتی credential چاپ نمی‌کند؛ `target` در health بدون user/password
  است.
- هرگز از دیتابیس production برای تست استفاده نکنید؛ تست‌ها روی PGlite یا
  `TEST_DATABASE_URL` دورریختنی اجرا می‌شوند.
