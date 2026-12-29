# DATABASE

> وضعیت: **PostgreSQL** دیتابیس زنده و تولیدی است. SQLite فقط به‌عنوان درایور
> قدیمی (rollback + منبع import) و Prisma/MySQL فقط به‌عنوان مسیر مرجع در مخزن
> مانده‌اند. هیچ‌کدام در زمان اجرا استفاده نمی‌شوند.

## معماری لایه داده

```
UI / Server Actions / Route Handlers
        │  (فقط اینترفیس‌ها — هیچ import مستقیم درایور)
        ▼
src/server/repositories/types.ts    ← قرارداد داده
        │
        ▼
src/server/repositories/index.ts    ← تنها نقطه انتخاب درایور (getRepositories)
        │
        ├── postgres.ts  (پیش‌فرض)   Drizzle ORM + PostgreSQL
        │        ├── drizzle-orm/node-postgres → pg Pool → DATABASE_URL
        │        │      (Aiven / Render / Supabase / CI)
        │        └── drizzle-orm/pglite → موتور PostgreSQL درون‌فرآیندی
        │               (dev محلی بدون سرور + کل تست‌ها)
        │
        ├── sqlite.ts    (قدیمی)     Drizzle + better-sqlite3 → data/codenova.db
        │                              فقط با DB_DRIVER=sqlite
        │
        └── prisma/reference/prisma-repositories.ts  (مرجع MySQL، اجرا نمی‌شود)
```

هر دو درایور زنده (postgres/pglite) از **یک** implementation استفاده می‌کنند:
`postgres.ts` علیه `AppPgDatabase` (نوع dialect-level در
`src/db/pg-types.ts`) نوشته شده است، پس تفاوت pg/PGlite فقط در ساخت کلاینت است
(`src/db/pg.ts`) و SQL اجراشده در هر دو یکسان است.

## فایل‌های کلیدی

| مسیر | نقش |
|---|---|
| `src/db/schema.pg.ts` | اسکیمای PostgreSQL (۲۲ جدول، منبع حقیقت) |
| `drizzle-pg/` | migrationهای PostgreSQL (SQL) + snapshot + journal |
| `drizzle.config.pg.ts` | تنظیم Drizzle Kit برای تولید migration |
| `src/db/pg.ts` | اتصال (pg/PGlite)، اجرای migration، seed، health |
| `src/db/seed.pg.ts` | seed idempotent محتوا از `src/content` |
| `src/db/schema.ts`, `src/db/client.ts`, `drizzle/`, `drizzle.config.json` | **قدیمی** SQLite — دست‌نخورده، برای rollback و import |
| `scripts/db-migrate.ts` / `db-seed.ts` / `db-status.ts` | عملیات دستی/CI |
| `scripts/import-sqlite-to-postgres.ts` | import ایمن داده قدیمی (dry-run پیش‌فرض) |
| `src/app/api/health` | probe عملیاتی |

## مدل‌ها (۴۲ جدول؛ ۲۲ جدول پایه + ۲۰ جدول ماژول‌های بعدی)

`users`, `user_roles`, `courses`, `lessons`, `exercises`, `enrollments`,
`lesson_progress`, `submissions`, `quiz_attempts`, `submission_history`,
`lesson_notes`, `lesson_bookmarks`, `audit_logs`, `content_revisions`,
`site_settings`, `blog_profiles`, `blog_follows`, `blog_posts`,
`blog_post_likes`, `blog_comments`, `blog_reports`, `notifications`

یادداشت NovaVerse (۲۰۲۶-۱۲-۲۹، migration `0010_novaverse`):
- ۱۴ جدول نو: `novaverse_profiles`, `novaverse_xp_events`, `novaverse_skills`,
  `novaverse_quest_claims`, `novaverse_achievements`, `novaverse_inventory`,
  `novaverse_league_entries`, `novaverse_boss_steps`, `novaverse_squads`,
  `novaverse_squad_members`, `novaverse_friendships`, `novaverse_blocks`,
  `novaverse_duels`, `novaverse_reports` — همه با `ON DELETE cascade` از `users`.
- `novaverse_xp_events` تنها مسیر نوشتن XP است و روی
  `(user_id, source, source_key)` یونیک است؛ `novaverse_profiles` مجموع
  `xp_total`/`coins` را نگه می‌دارد (projection از همان رویدادها).
- ایندکس‌های کلیدی: `novaverse_xp_events_user_source_idx` (یکتا)،
  `novaverse_quest_claims_user_quest_period_idx` (یکتا)،
  `novaverse_achievements_user_key_idx` (یکتا)،
  `novaverse_inventory_user_item_idx` (یکتا)،
  `novaverse_boss_steps_user_step_idx` (یکتا)،
  `novaverse_squads_code_unique`، `novaverse_league_entries_user_week_idx`.
- جزئیات قواعد و API: `docs/NOVAVERSE.md`.

تغییرهای مرحله‌ی مدیریت محتوا (۲۰۲۶-۱۲-۲۸):
- `lessons.status` و `exercises.status` (`published` پیش‌فرض؛ `draft` برای
  پیش‌نویس‌های مدیریت) — مقدارهای دیگر مجاز نیستند (چک لایه‌ی نوشتن).
- `content_revisions`: عکس لحظه‌ای (snapshot) محتوای **پیش از هر تغییر** —
  ستون‌ها: `entity_type` (`lesson`|`exercise`)، `entity_key`
  (`course_slug/lesson_slug` برای درس، `slug` برای تمرین)، `snapshot` (JSON)،
  `note`، `actor_id` (FK → users، `SET NULL`)، `created_at`؛
  ایندکس `content_revisions_entity_idx (entity_type, entity_key, created_at)`.
  هم‌تراکنش با نوشتن و ردیف audit ثبت می‌شود؛ rollback همیشه ممکن است.

تغییرات فاز ۳ — وبلاگ نووا (۲۰۲۶-۱۲-۲۸):
- `blog_profiles`: `id` uuid PK، `user_id` یکتا (FK → users، cascade)، `username` یکتا
  (`^[a-z0-9_]{3,32}$` — در سرویس enforce و یکتایی در دیتابیس)، `display_name` (≤۸۰)،
  `bio` (≤۲۸۰)، `created_at`/`updated_at`.
- `blog_posts`: `id` uuid PK، `author_id` (FK → users، cascade)، `slug` یکتا (کورِ تصادفی)،
  `title` (≤۱۸۰)، `excerpt` (≤۲۸۰)، `body_markdown` (≤۲۰٬۰۰۰)،
  `status` (`draft|pending_review|published|hidden`)، `like_count`/`comment_count` دنورمالایزشده
  (همان تراکنشِ لایک/کامنت)، `published_at` (null تا زمان انتشار). ایندکس‌های
  `blog_posts_status_published_idx (status, published_at)` و `blog_posts_author_idx (author_id, created_at)`.
- `blog_post_likes`: `id` uuid PK، `post_id` + `user_id` یکتا (FK cascade) — یک لایک هر کاربر.
- `blog_follows`: `id` uuid PK، `follower_id` + `followed_id` یکتا (FK cascade)، ایندکس `followed_id`.
- `blog_comments`: `id` uuid PK، `post_id` (FK cascade)، `author_id` (FK cascade)،
  `parent_id` (self-FK، `SET NULL` — پاسخ واحدِ سلسله‌مراتبی)، `body` (≤۲۰۰۰)،
  `status` (`visible|hidden`). ایندکس `(post_id, created_at)`. شمارنده‌ی کامنت‌های
  قابل‌نمایش روی پست نگه‌داری می‌شود.
- `blog_reports`: `id` uuid PK، `reporter_id` (FK → users، `SET NULL`)،
  `target_type` (`post|comment`)، `target_id` (پلی‌مورفیک — عمداً بدون FK)،
  `reason` (`spam|abuse|misinformation|copyright|appeal|other`)، `details` (≤۱۰۰۰)،
  `is_appeal` (اعتراض نویسنده به تصمیم نظارتی)، `status` (`open|resolved|dismissed`)،
  `resolved_by`/`resolved_at`. ایندکس `(status, created_at)`.
- `notifications`: `id` uuid PK، `user_id` (FK cascade)، `category`
  (`blog|social|system|security`)، `kind` (مثلاً `blog.post.liked`)، `actor_id`
  (FK → users، `SET NULL`)، `title` (≤۲۰۰)، `href` (مسیر داخلی ≤۳۰۰)،
  `read_at` (null = خوانده‌نشده). ایندکس‌های `(user_id, created_at)` و `(user_id, read_at)`.

تغییرات مرحله‌ی ۴ — «هوش یادگیری» (۲۰۲۶-۱۲-۲۸):
- `learning_profiles`: یک ردیف به ازای هر حساب (`user_id` PK، FK cascade) — کاملاً
  **خصوصی**: هیچ سطح ادمین/staff به آن دسترسی ندارد. `self_level` (`unknown|beginner|intermediate|advanced`)،
  `placement_level` (پیشنهاد قطعیِ آزمون ثابت، null تا قبل از شرکت)، `confirmed_level`
  (سطحِ نهایی و رکورددار)، `goals`/`interests` (JSON string[] با کلیدهای کنترل‌شده در
  `src/lib/learning-shared.ts`)، `weekly_minutes`، `active_path` (slug مسیر گلچین‌شده،
  null = پیشنهاد خودکار بر پایه‌ی پیشرفت)، `skipped_course_slugs` (JSON string[] —
  «این را بلدم»؛ فقط برای پیش‌نیاز مسیرها، هرگز XP/تکمیل نمی‌دهد)، `onboarding_state`
  (`pending|completed|skipped`) و `onboarding_completed_at`.
- `notification_preferences`: `user_id` + `category` (`blog|social|system`، یکتا با
  ایندکس `notification_preferences_user_category_idx`)، `in_app_enabled` (پیش‌فرض true)،
  `push_enabled` (پیش‌فرض false). دسته‌ی `security` عمداً قابل ذخیره نیست — همیشه و
  همه‌جا تحویل داده می‌شود. ردیفِ وجودنداشته = in-app روشن / push خاموش.
- `push_subscriptions`: اشتراک‌های Web Push (`endpoint` یکتا با ایندکس، `p256dh`، `auth`،
  `user_agent` اختیاری ≤۳۰۰). endpoint مثل credential است و فقط نزد مالک نگه‌داری می‌شود.
- `normalize_search_text(text)`: تابع `IMMUTABLE PARALLEL SAFE` برای نرمال‌سازی
  فارسی/عربی (صورت‌های عربی ی/ک/ا، اعراب و تطویل، ZWNJ → فاصله، ارقام فارسی/عربی →
  ASCII، حذف نشانه‌های جهت؛ Latin به حروف کوچک). برای جست‌وجوی تمام‌متن با
  پیکربندی `'simple'` استفاده می‌شود؛ `src/server/services/search.ts` آینه‌ی TS آن را دارد.
- ایندکس‌های جست‌وجو (GIN روی expression): `courses_search_idx` (title||description)،
  `lessons_search_idx` (title||content)، `blog_posts_search_idx` (WHERE published؛
  title||excerpt||body_markdown)، `blog_profiles_search_idx` (username||display_name).
- این جدول‌ها **مخصوص PostgreSQL/PGlite** هستند؛ درایور legacy SQLite برای ماژول وبلاگ
  و هوش یادگیری `RepositoryUnsupportedError` می‌دهد (همان الگوی admin content) — تک
  پیاده‌سازی مرجع.

تغییرات مرحله‌ی RBAC/تنظیمات (۲۰۲۶-۱۲-۲۸):
- `site_settings`: `id` uuid (`gen_random_uuid()`) PK، `key` متن **یکتا**، `value`
  متن (JSON)، `updated_by` (FK → users، `SET NULL`)، `updated_at` (timestamptz).
  فقط کلیدهای تعریف‌شده در `src/server/services/settings.ts` مجازند؛ نوشتن super_admin-only.
- ایندکس جدید `audit_logs_created_at_idx` روی `audit_logs (created_at)` برای نمای
  صفحه‌بندی‌شده‌ی امنیتی (`/admin/security`).

نام جدول/ستون‌ها و نام indexها **عیناً** مثل نسخه SQLite است تا import و
همچنین کوئری‌های موجود بدون تغییر بمانند.

### تفاوت‌های عمدی نوع داده

| SQLite | PostgreSQL | دلیل |
|---|---|---|
| `integer` (epoch ms) | `timestamptz` | نوع زمانی واقعی، مقایسه/ایندکس درست |
| `integer` (0/1) | `boolean` | نوع بولی بومی |
| `integer PRIMARY KEY AUTOINCREMENT` | `integer GENERATED BY DEFAULT AS IDENTITY` | اجازه درج ID تاریخی هنگام import + sequence قابل reset |
| `text` حاوی JSON | `text` (همان JSON) | حفظ بایت‌به‌بایت داده و صفر تغییر در رفتار خواندن/نوشتن. مهاجرت به `jsonb` یک تغییر جداگانه و رفتار-محور است. |

### اصولی که تغییر نکرده‌اند

- ایمیل یکتا؛ رمز فقط هش bcrypt (cost=10).
- کلید پیشرفت روی **slug** پایدار (`courseSlug`/`lessonSlug`).
- `completedAt` همیشه **قدیمی‌ترین** تکمیل را نگه می‌دارد
  (`LEAST`/`COALESCE` معادل `MIN`/`COALESCE` در SQLite) و درس تکمیل‌شده هرگز
  به `in_progress` برنمی‌گردد (`GREATEST` معادل `MAX`).
- merge پیشرفت مهمان idempotent است و امتیاز آزمون‌ها **سمت سرور** بازداوری
  می‌شود.
- یادداشت‌ها last-writer-wins بر اساس `updatedAt`.
- هر کوئری با `userId` محدود می‌شود.
- seed محتوا idempotent است (upsert بر اساس slug) و ID درس‌ها را حفظ می‌کند.

## متغیرهای محیطی

| متغیر | کاربرد | پیش‌فرض |
|---|---|---|
| `DATABASE_URL` | رشته اتصال PostgreSQL | — (اگر خالی باشد: PGlite) |
| `DB_DRIVER` | `auto` \| `postgres` \| `pglite` \| `sqlite` | `auto` |
| `DB_PGLITE_DIR` | مسیر داده موتور درون‌فرآیندی | `./data/pglite` |
| `DB_AUTO_MIGRATE` | اجرای migration در استارتاپ | pglite: true، postgres: `NODE_ENV!=="production"` |
| `DB_AUTO_SEED` | seed محتوا در استارتاپ | pglite: `true`، **postgres: `false`** |
| `DB_POOL_MAX` / `DB_CONNECT_TIMEOUT_MS` | تنظیم pool | **`5`** / `10000` |
| `DB_SSL` / `DB_SSL_CA` / `DB_SSL_REJECT_UNAUTHORIZED` | TLS — تنها راه کنترل TLS | TLS خاموش / — / `true` (اعتبارسنجی روشن) |
| `DB_FILE` | فایل SQLite (قدیمی/منبع import) | `./data/codenova.db` |
| `PRISMA_DATABASE_URL` | فقط Prisma CLI (MySQL مرجع) | — |
| `AUTH_SECRET` | امضای JWT نشست (الزامی) | — |

`.env` هرگز commit نمی‌شود؛ الگو در `.env.example`.

### قواعد انتخاب درایور

1. `DB_DRIVER` اگر صریح ست شده باشد.
2. در غیر این صورت `DATABASE_URL` با پیشوند `postgres://`/`postgresql://` →
   `postgres`.
3. در غیر این صورت → `pglite` (dev محلی بدون سرور، بدون هیچ تنظیمی).

اگر `DATABASE_URL` ست باشد ولی PostgreSQL نباشد (مثلاً `mysql://`)، برنامه با
پیام صریح **خطا می‌دهد** و بی‌صدا روی دیتابیس موقت نمی‌افتد. در **production**
نبودِ `DATABASE_URL` هم خطاست (fallback خودکار به PGlite ممنوع؛ فقط با
`DB_DRIVER=pglite` صریح).

### TLS

- پارامترهای SSL در `DATABASE_URL` (`sslmode`, `sslrootcert`, `ssl`, …) قبل از
  رسیدن به درایور **حذف** می‌شوند و نمی‌توانند تنظیمات TLS را override کنند.
- `DB_SSL=true` (یا `require`) → TLS روشن؛ `DB_SSL=false` صریح بر `sslmode` URL
  اولویت دارد.
- `DB_SSL_CA` → پین کردن CA ارائه‌دهنده (Aiven `ca.pem`).
- اعتبارسنجی گواهی پیش‌فرض **روشن** است؛ تنها مقدار دقیق
  `DB_SSL_REJECT_UNAUTHORIZED=false` آن را خاموش می‌کند (هیچ fallback خودکاری
  وجود ندارد).

## migration و seed

```bash
npm run db:generate   # بعد از تغییر src/db/schema.pg.ts: تولید SQL جدید
npm run db:migrate    # اعمال migrationهای pending (idempotent)
npm run db:seed       # upsert محتوای دوره/درس/تمرین
npm run db:status     # گزارش اتصال/تعداد migration/تعداد دوره
```

- migrationها در `drizzle-pg/` و ردیابی آن‌ها در `drizzle.__drizzle_migrations`
  است: `0000_init` (۱۳ جدول)، `0001_quiz_attempts_client_key_per_user`،
  `0002_account_disabled_at` (ستون `disabled_at` روی `users`)،
  `0003_content_studio` (ستون‌های `status` روی `lessons`/`exercises` و جدول
  `content_revisions`)،
  `0004_site_settings` (جدول `site_settings` + ایندکس یکتای `site_settings_key_idx`
  + ایندکس `audit_logs_created_at_idx`)،
  `0005_blog` (جدول‌های `blog_*` و `notifications` + ایندکس‌ها؛
  `parent_id` خودارجاع در `blog_comments`)،
  `0006_learning` (جدول‌های `learning_profiles`، `notification_preferences`،
  `push_subscriptions` + FK خودارجاع `blog_comments.parent_id` + تابع
  `normalize_search_text` + ایندکس‌های GIN جست‌وجو)
  (یکتایی `client_key` از حالت global به ترکیب `(user_id, client_key)` تغییر کرد).
  درایور قدیمی SQLite نیز همان توالی را در `0000…0008_learning.sql` دارد (parity؛
  اسکریپت وبلاگ روی SQLite عمداً پشتیبانی نمی‌شود).
- migrationهای اعمال‌شده ویرایش نمی‌شوند؛ تغییر جدید = فایل جدید در `drizzle-pg/`.
- روی **سرور واقعی**، هم `DB_AUTO_MIGRATE` و هم `DB_AUTO_SEED` پیش‌فرض خاموش‌اند؛
  migration و seed مرحله استقرار است (`npm run db:migrate` / `db:seed`) — در
  Render Free دستی، طبق docs/DEPLOYMENT.md. یک درخواست HTTP عادی هرگز seed
  نمی‌کند.
- PGlite محلی به‌طور خودکار migrate و seed می‌شود (همان رفتار قبلی SQLite).
- `db:migrate` / `db:seed` اگر درایور به‌طور غیرصریح روی PGlite بیفتد **خطا
  می‌دهند**؛ `.env` هم بدون override کردن متغیرهای محیط خوانده می‌شود.

## سلامت (Health)

`GET /api/health` یک probe **فقط-خواندنی** است: نه migrate می‌کند، نه seed، نه
هیچ نوشتنی. `200` وقتی دیتابیس در دسترس **و** schema مهاجرت‌شده باشد، در غیر این
صورت `503`. بدنه عمومی حداقلی است و هیچ host/port/نام دیتابیس/متن خطا ندارد:

```json
{
  "ok": true,
  "service": "codenova",
  "reachable": true,
  "latencyMs": 4,
  "checkedAt": "2026-12-27T14:26:53.410Z"
}
```

جزئیات تشخیصی (target، تعداد migration، تعداد دوره، متن خطا) فقط در لاگ سرور و
در خروجی محلی `npm run db:status` دیده می‌شود.

## تست

- پیش‌فرض: موتور PostgreSQL درون‌فرآیندی (PGlite) با migrationهای واقعی.
- اگر `TEST_DATABASE_URL` روی دامنه‌های Aiven (`aivencloud.com` / `aiven.io`)
  باشد، مجموعه تست **اجرا نمی‌شود** (تست‌ها جدول‌ها را truncate می‌کنند).
- برای اجرا روی سرور واقعی (CI service container):
  `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codenova_test npm test`
  — این URL باید یک دیتابیس **دورریختنی** باشد.
- تست درایور قدیمی SQLite هم نگه داشته شده تا رفتار قبلی رگرسیون نکند.

جزئیات اجرا و rollback: `docs/MIGRATION_SQLITE_TO_POSTGRES.md`.
مراحل Aiven/Render: `docs/DEPLOYMENT.md`.
