# ARCHITECTURE

## Stack
- Next.js 16 (App Router, Turbopack) + TypeScript + Tailwind CSS v4
- framer-motion (انیمیشن)، Monaco Editor (ادیتور کد)
- Drizzle ORM + PostgreSQL (دیتابیس زنده: `pg` Pool روی Aiven/Render/Supabase؛
  موتور PostgreSQL درون‌فرآیندی PGlite برای dev محلی و تست‌ها)
- NextAuth (Auth.js) v5 + bcryptjs (احراز هویت Credentials/JWT)
- Prisma ORM 7 + @prisma/adapter-mariadb (مرجع قدیمی MySQL — `prisma/`؛ در زمان اجرا استفاده نمی‌شود)
- better-sqlite3 + Drizzle SQLite (درایور قدیمی — فقط `DB_DRIVER=sqlite` و import)
- فونت‌های محلی Vazirmatn/JetBrains Mono از @fontsource (بدون Google Fonts)

## تصمیمات کلیدی
- **لایه داده پشت اینترفیس repository**: UI/اکشن‌ها/روت‌ها فقط
  `src/server/repositories/types.ts` را می‌شناسند؛ درایور (PostgreSQL پیش‌فرض،
  PGlite محلی، SQLite قدیمی) پشت `getRepositories()` عوض می‌شود. هر دو مسیر
  PostgreSQL از یک implementation مشترک (`postgres.ts`) استفاده می‌کنند.
- **پیشرفت local-first و تفکیک حساب‌ها**: مهمان‌ها روی کلید legacy
  localStorage؛ کاربران لاگین‌شده روی کلید جداگانه به‌ازای user id و علاوه
  بر آن روی DB. ProgressSync پیشرفت مهمان را ابتدا به store کاربر منتقل
  می‌کند، سپس آن را با DB merge می‌کند؛ تاریخ تکمیل هم حفظ می‌شود.
- **Snapshot cache در store کلاینت**: `useSyncExternalStore` نیاز به
  reference پایدار دارد؛ `getProgress` برای هر store فقط وقتی raw string
  عوض شود دوباره parse می‌کند (ریشه رفع باگ کرش پیشرفت).
- **proxy به‌جای middleware** (قرارداد Next 16) با کانفیگ edge-safe جدا
  (`auth.config.ts`) تا درایور دیتابیس (pg/PGlite/better-sqlite3) و bcryptjs
  وارد edge runtime نشوند.
- **بیلد کاملاً آفلاین**: فونت محلی، مهاجرت‌های SQL commit شده، seed خودکار.
- Hero سه‌بعدی Three.js حذف شد (کد مرده + وابستگی سنگین؛ طبق محدودیت
  «کتابخانه UI سنگین ممنوع»).

## لایه‌ها
- `src/app`: routeها (marketing / auth / learn / lab / dashboard / api)
- `src/components`: UI، layout، learning، providers
- `src/features/progress`: storage + hooks + types + actions + sync
- `src/server`: repositories (types/postgres/sqlite/index/errors) + services
  (auth-service, progress-validation)
- `src/db`: `schema.pg.ts` (PostgreSQL، منبع حقیقت) + `pg.ts` (اتصال، migration،
  seed، health) + `seed.pg.ts`؛ `schema.ts`/`client.ts`/`seed.ts` نسخه قدیمی SQLite
- `drizzle-pg/`: migrationهای PostgreSQL؛ `drizzle/`: migrationهای SQLite (قدیمی، حفظ‌شده)
- `src/content`: منبع حقیقت محتوا (courses/lessons/exercises)
- `prisma/`: schema MySQL + reference implementation (مرجع، اجرا نمی‌شود)

## آینده
- گسترش محتوا به ۱۰ دوره/۸۰+ درس
- pass انیمیشن پیشرفته (parallax/sticky/tilt/reduced-motion/skeletons)
- صفحات جدید (pricing/about/roadmap/faq/contact/changelog؛ blog/profile پیاده شده‌اند)
- runner ایزوله کد + داوری تمرین + quiz engine
