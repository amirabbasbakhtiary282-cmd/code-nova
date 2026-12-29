# پنل مدیریت — مراحل اول تا ششم (Admin Panel)

تاریخ به‌روزرسانی: ۲۰۲۶-۱۲-۲۸ · وضعیت: پیاده‌سازی‌شده (مرحله ۶: RBAC کامل + گزارش‌ها + امنیت + تنظیمات)

این سند معماری RBAC، روش دسترسی مدیر، مدل نقش‌ها، چرخه حیات حساب (فعال/غیرفعال)،
ماژول دوره‌ها، استودیو محتوا (درس‌ها/تمرین‌ها به‌عنوان موجودیت‌های دیتابیس)، گزارش‌های
تجمیعی، نمای audit_logs و تنظیمات اجباری سایت را توضیح می‌دهد. داشبورد آمار واقعی +
ناوبری ماژولار (مرحله اول)، مدیریت کاربران/نقش‌ها (مرحله دوم)، غیرفعال‌سازی حساب
(مرحله سوم)، مدیریت دوره‌ها (مرحله چهارم)، استودیو محتوا با تاریخچه بازبینی (مرحله پنجم)
و RBAC کامل + گزارش‌ها/امنیت/تنظیمات واقعی (مرحله ششم) در دسترس‌اند.
هیچ ماژول placeholder در `/admin` باقی نمانده است — `/admin/blog` هم واقعی شد (فاز ۳).

## الزامات امنیتی که رعایت شده

1. **مجوز فقط سمت سرور.** صفحه‌ها، layout پنل و APIها نقش را از دیتابیس می‌خوانند؛
   هیچ ورودی کلاینتی (query، body، header، JWT) نمی‌تواند نقش بدهد.
2. **دسترسی پیش‌فرض رد می‌شود.** نقش‌های `learner`، `mentor` و هر نقش ناشناخته هیچ
   مجوز مدیریتی ندارند. ماتریس نگاشت نقش→مجوز در کد (`permissions.ts`) است و deny-by-default
   است؛ ببینید «نقش‌ها و مجوزها» در ادامه.
3. **نقش در هر درخواست تازه خوانده می‌شود.** `getAdminAccess()` → `auth()` (نشست
   معتبر) → `user_roles` در دیتابیس. لغو نقش، در همان درخواست بعدی اعمال می‌شود.
   JWT هیچ claim نقشی ندارد، پس دستکاری JWT مجوز نمی‌دهد.
4. **مخفی‌کردن دکمه کافی نیست.** لینک پنل مدیریت در header/footer عمومی نیست؛ دسترسی
   فقط از URL مستقیم و پس از بررسی سروری ممکن است. صفحات placeholder هم پشت همان
   نگهبان سروری هستند.
5. **تفکیک مرز edge و سرور.** proxy فقط بررسی می‌کند «کسی وارد شده» (guest →
   `/login?callbackUrl=...`). تصمیم «این کاربر مدیر است؟» در layout/صفحه/API سمت
   سرور گرفته می‌شود، چون proxy به DB دسترسی ندارد. `/api/admin/*` عمداً در لیست
   proxy نیست تا 401/403 با JSON (نه HTML) برگردد.
6. **بدون داده ساختگی.** داشبورد فقط COUNT واقعی روی جدول‌های موجود را نشان می‌دهد؛
   در صورت خطای DB، صفحه خطا نشان می‌دهد و به‌جای صفر «خالی» نمایش نمی‌دهد.
7. **تجمیع بدون PII.** داشبورد و `/admin/reports` فقط COUNT/GROUP BY بدون ایمیل/نام
   نمایش می‌دهند؛ فهرست کاربران فقط پشت `admin:users:view` است. `/admin/security` برای
   `admin:security:view` (فقط admin/super_admin) است و نام بازیگر را بدون ایمیل نشان می‌دهد.
8. **بدون migration اجراشده روی دیتابیس زنده.** مرحله اول به تغییر اسکیما نیاز
   ندارد (نقش متنی آزاد است و جدول‌ها موجودند). به Aiven/Render وصل نشدیم،
   migration/seed اجرا نکردیم و داده زنده تغییر نکرد.

## معماری RBAC

```
src/server/authz/permissions.ts   سیاست خالص (بدون DB/فریم‌ورک) — قابل‌آزمون
src/server/authz/session.ts       نگهبان سروری: auth() → DB → تصمیم
src/app/admin/forbidden.tsx       مرز 403 (RTL، طراحی کدنوا)
src/app/admin/unauthorized.tsx    مرز 401 (RTL، لینک ورود)
src/app/admin/(panel)/layout.tsx  اجرای مجوز برای کل زیردرخت /admin
src/app/admin/(panel)/**/page.tsx صفحات (داشبورد واقعی + placeholderها)
src/app/api/admin/overview/route.ts  API محافظت‌شده (401/403/200 JSON)
src/server/repositories/*         roles.listRolesForUser + admin.getOverviewStats
```

### نقش‌ها و مجوزها (مرحله ۶ — deny-by-default)

| نقش | نگاشت مجوز (کد) | توضیح |
| --- | --- | --- |
| `learner` | هیچ‌کدام | زبان‌آموز عادی |
| `mentor` | هیچ‌کدام | مربی — مجوز مدیریتی ندارند |
| `admin` | همه به‌جز `admin:settings:manage` و `admin:roles:manage` | اپراتور کامل پنل، بدون تغییر تنظیمات و بدون اعطای نقش admin |
| `super_admin` | همه (`SUPER_ADMIN_PERMISSIONS`) | مدیر ارشد؛ تنها نقشی که می‌تواند تنظیمات را تغییر دهد و نقش admin/super را مدیریت کند |
| `content_manager` | access + courses(view/manage) + content(view/manage) + blog(view/manage/review) | مدیر محتوا — بدون کاربر/امنیت/تنظیمات |
| `writer` | access + blog(view/manage) | نویسنده وبلاگ — انتشار ندارد (انتشار با reviewer/content_manager) |
| `reviewer` | access + blog(view/review) | بازبین — فقط گیت انتشار/بازبینی |
| `instructor` | access + courses(view) + content(view) | مدرس — فقط خواندن محتوا |
| `moderator` | access + blog(view/moderate) | مدیر محتوای اجتماعی — فقط رفع گزارش‌ها |
| `analyst` | access + stats(view) + reports(view) | تحلیل‌گر — فقط تجمیعی، بدون داده‌ی تکی |
| نقش ناشناخته/تایپی | هیچ‌کدام | deny-by-default در `ROLE_PERMISSIONS` |

مجوزهای فردی: `admin:access`، `admin:stats:view`، `admin:users:view|manage`،
`admin:courses:view|manage`، `admin:content:view|manage`، `admin:blog:view|manage|review|moderate`،
`admin:reports:view`، `admin:security:view`، `admin:settings:view|manage`، `admin:roles:manage`.

**اعطای نقش `admin` فقط برای `super_admin` است** (مجوز `admin:roles:manage`)؛ `admin` معمولی
نمی‌تواند خودش یا دیگری را به `admin` ارتقا/تنزل دهد. `super_admin` هرگز از پنل قابل اعطا
نیست — فقط با دسترسی کنترل‌شده‌ی دیتابیس (مانند ساخت اولین admin) اضافه می‌شود. اعطای نقش‌های
سایر staff (محتوایی/تحلیل‌گر/…) با `admin:users:manage` ممکن است.

نقش‌ها به‌صورت متنی آزاد در `user_roles.role` ذخیره می‌شوند و `(user_id, role)` یکتا
است. یک کاربر می‌تواند چند نقش داشته باشد؛ مجوزها اجتماع (union) هستند. نرمال‌سازی
( lowercase + trim + dedupe ) در `normalizeRoles` انجام می‌شود و ورودی نامعتبر
هرگز امتیاز نمی‌دهد.

### مدل نقش و محدودیت‌ها (مرحله ۶ — همچنان مستند)

- `role` همچنان ستون `text` بدون enum/CHECK است؛ نام نقش در سطح دیتابیس محدود نمی‌شود
  و تایپ اشتباه، نقش بی‌اثر می‌سازد. این عمدی است: ماتریس نقش→مجوز **در کد** زندگی
  می‌کند (یک منبع حقیقت) و اضافه‌کردن نقش جدید = یک ردیف نقشه در `permissions.ts`،
  بدون migration.
- تعمد در این است که منبع مرجع دوم (جدول permissions در دیتابیس) ساخته نشود؛ اگر روزی
  نقش‌های پویا/tenant-scoped لازم شد، آن تصمیم معماری جدا است + migration.
- مجوزها همچنان فقط در کد تعریف می‌شوند؛ deny-by-default تضمین‌شده و unit-tested.

### تغییر نقش از پنل (با تفکیک super_admin)
- اعطا/لغو نقش‌های staff (غیر از `admin`) از `/admin/users/[id]` با تأیید عمل و audit
  (`admin.user.role.grant|revoke`)؛ نیازمند `admin:users:manage`.
- اعطا/لغو نقش `admin` فقط برای holder مجوز `admin:roles:manage` (یعنی super_admin)؛
  درخواست admin معمولی با پیام «تغییر نقش «مدیر» فقط برای مدیر ارشد مجاز است.» رد می‌شود.
- `super_admin` از پنل قابل اعطا نیست؛ فقط اپراتور دیتابیس.

## صفحات و وضعیت آن‌ها

| مسیر | وضعیت | توضیح |
| --- | --- | --- |
| `/admin` | واقعی | آمار زنده (کاربران، مدیران، مربی‌ها، زبان‌آموزان فعال، دوره‌ها، درس‌ها، تمرین‌ها، ثبت‌نام‌ها، پیشرفت، آزمون‌ها، ارسال‌ها، یادداشت/نشان، رویدادها، کاربر جدید ۷/۳۰ روز) |
| `/admin/users` | واقعی (مرحله ۲+۳) | فهرست واقعی با جست‌وجو، فیلتر نقش/تاریخ/**وضعیت حساب**، ترتیب و صفحه‌بندی؛ جزئیات حساب؛ اعطا/لغو نقش (`mentor`، `admin`)؛ **فعال/غیرفعال‌سازی حساب**. حذف دائمی حساب وجود ندارد |
| `/admin/courses` | واقعی (مرحله ۴) | فهرست واقعی با جست‌وجو/فیلتر وضعیت/ترتیب/صفحه‌بندی؛ ساخت دوره پیش‌نویس؛ انتشار/لغو انتشار؛ جابجایی ترتیب؛ سلامت دوره |
| `/admin/courses/[slug]` | واقعی (مرحله ۴) | آمار واقعی دوره، یافته‌های سلامت، انتشار/لغو انتشار تأیید‌محور، ترتیب نمایش |
| `/admin/content` | واقعی (مرحله ۵) | هاب استودیو محتوا: شمارش زنده درس‌ها/تمرین‌ها و پیش‌نویس‌ها |
| `/admin/content/lessons` | واقعی (مرحله ۵) | فهرست درس‌ها با جست‌وجو/فیلتر دوره/وضعیت؛ ساخت پیش‌نویس درس |
| `/admin/content/lessons/[courseSlug]/[lessonSlug]` | واقعی (مرحله ۵) | ویرایش کامل درس با اعتبارسنجی سروری + انتشار/لغو انتشار + تاریخچه بازبینی و بازگردانی |
| `/admin/content/exercises` | واقعی (مرحله ۵) | فهرست تمرین‌ها با جست‌وجو/فیلتر دوره/وضعیت؛ ساخت پیش‌نویس تمرین |
| `/admin/content/exercises/[slug]` | واقعی (مرحله ۵) | ویرایش کامل تمرین با اعتبارسنجی سروری + انتشار/لغو انتشار + تاریخچه بازبینی |
| `/admin/blog` | واقعی (فاز ۳) | آمار زنده (پیش‌نویس/منتظر بازبینی/منتشر/مخفی/گزارش باز)؛ صف بازبینی FIFO — انتشار و «رد به پیش‌نویس»؛ فهرست همه‌ی مقاله‌ها با جست‌وجو و فیلتر وضعیت؛ صف گزارش‌ها — «مخفی‌کردن محتوا» (فقط moderator) یا «رد گزارش»؛ همه تراکنشی + ردیف `audit_logs` |
| `/admin/reports` | واقعی (مرحله ۶) | گزارش‌های تجمیعی ۱۴روزه UTC + ۵ دوره برتر بر اساس ثبت‌نام؛ PII-free؛ روزهای بی‌داده صفر نمایش داده می‌شوند |
| `/admin/security` | واقعی (مرحله ۶) | نمایش صفحه‌بندی‌شده‌ی `audit_logs` (جدیدترین اول) با فیلتر پیشوند `action`؛ بدون ایمیل بازیگر؛ نشست‌ها stateless JWT‌اند و تک‌تک قابل ابطال نیستند — اثر غیرفعال‌سازی حساب بلافاصله اعمال می‌شود |
| `/admin/settings` | واقعی (مرحله ۶) | تنظیمات اجباری سایت در `site_settings` — `site.registration.open` (بستن ثبت‌نام عمومی) و `site.announcement.banner` (اعلان سراسری)؛ خواندن با `admin:settings:view`، تغییر فقط با `admin:settings:manage` (super_admin) |

هیچ ماژول placeholder در `/admin` باقی نیست؛ همه‌ی صفحه‌ها داده‌ی زنده می‌خوانند و
اقدام‌های تخریب‌گر (انتشار/رد/مخفی‌سازی/حل گزارش) با تأیید صریح و ثبت audit انجام می‌شوند.
حذف دائمی مقاله عمداً وجود ندارد — مسیر امن `hidden` است.

**ناوبری هوشیار به مجوز:** آیتم‌های `AdminNav` بر اساس مجوزهای holder فیلتر می‌شوند؛
صفحه‌ها همان مجوزها را سمت سرور دوباره بررسی می‌کنند (defense in depth). کاربرِ
بدون `admin:stats:view` که به `/admin` برود، به اولین ماژول مجاز خود منتقل می‌شود.

### چرا `(panel)` و `forbidden.tsx` بیرون از آن؟

در Next، مرز `forbidden.tsx`/`unauthorized.tsx` یک سطح بالاتر از layout‌ای است که
خطا را پرتاب می‌کند. بنابراین نگهبان در layout گروه `(panel)` است و مرزها در
`app/admin/` قرار دارند. URLها بدون تغییر ماندند (گروه مسیر را تغییر نمی‌دهد).
همچنین `experimental.authInterrupts: true` در `next.config.ts` لازم است؛ بدون آن
`forbidden()`/`unauthorized()` خطای سرور (500) می‌دهند.

دکمه‌های این بخش از `ButtonLink` (کامپوننت کلاینتی) استفاده می‌کنند، نه
`buttonClass` که فقط در کلاینت قابل فراخوانی است.

## API

- `GET /api/admin/overview` → 401 برای مهمان، 403 برای کاربر عادی، 200 + آمار واقعی
  برای مدیر. خطای DB → 500 با payload خالی (نه صفرهای جعلی).
- آمار از `AdminRepository.getOverviewStats()` می‌آید که در هر دو درایور
  PostgreSQL و SQLite پیاده شده و همان قرارداد را دارد.

## آمار داشبورد (منشأ هر عدد)

`users`, `admins`, `mentors`, `courses`, `publishedCourses`, `lessons`, `exercises`,
`enrollments`, `completedLessons`, `inProgressLessons`, `activeLearners`,
`quizAttempts`, `passedQuizAttempts` (آستانه موفقیت ۶۰٪ مطابق
`src/features/quiz/grading.ts`), `submissions`, `submissionHistory`, `notes`,
`bookmarks`, `auditLogs`, `newUsers7d`, `newUsers30d`.

## migrationها (مرحله ۲)

مرحله ۲ **هیچ migration جدیدی ندارد** و هیچ تغییر schema ای لازم نیست. کد مرحله دوم
فقط از ستون‌ها و جدول‌های migrationهای موجود (`0000_init` و `0001_quiz_attempts_client_key_per_user`)
استفاده می‌کند. `drizzle-pg/meta/_journal.json` و snapshotها دقیقاً با همان دو migration
سازگارند؛ `drizzle-kit check` روی آن‌ها باید بدون تغییر پاس شود.

- فیلتر نقش روی `user_roles` با `exists` انجام می‌شود و از ایندکس یکتای موجود
  `(user_id, role)` بهره می‌گیرد. اگر حجم جدول نقش‌ها بزرگ شد، ایندکس روی `role` باید
  به‌صورت یک migration جداگانه، بازبینی‌شده و خارج از این مرحله اضافه شود.
- هیچ اتصالی به Aiven یا Render برقرار نشده، هیچ SQL روی دیتابیس واقعی اجرا نشده و هیچ
  seed یا migration اجرا نشده است.

## مدیریت کاربران (مرحله ۲)

### قابلیت‌ها
- **فهرست** (`/admin/users`): جست‌وجو روی نام، ایمیل یا شناسه (LIKE با escape)، فیلتر
  نقش (allowlist)، بازه‌ی تاریخ عضویت (شامل روز پایان)، ترتیب (`newest`، `oldest`،
  `name`، `email`؛ هر مقدار دیگر ۴۰۰ می‌گیرد)، صفحه‌بندی ۲۰تایی سمت سرور.
- **جزئیات** (`/admin/users/[id]`): شناسه، نام، ایمیل، تاریخ عضویت، نقش‌ها.
  رمز، `password_hash`، توکن یا هر ستون دیگری نمایش داده یا برگردانده نمی‌شود.
- **اقدامات** (هر کدام تأیید می‌خواهد، Server Action، پیام نتیجه‌ی فارسی):
  اعطا/لغو نقش `mentor` یا `admin`.
- **خارج از این مرحله:** حذف دائمی حساب (عمداً پیاده‌سازی نشده است). فعال/غیرفعال‌سازی
  حساب در مرحله ۳ (چرخه حیات حساب) اضافه شد؛ ببینید بخش مرحله ۳ در ادامه‌ی این سند.

### قواعد (سیاست خالص در `src/server/authz/user-management.ts`)
- فقط `mentor` و `admin` از پنل قابل تغییرند. نقش‌های آینده (`super_admin`،
  `content_manager`، `instructor`، `moderator`، `analyst`) و `learner` پذیرفته نمی‌شوند؛
  بنابراین حتی درخواست ساختگی هم نمی‌تواند نقش بی‌مجوز بسازد.
- مدیر نمی‌تواند نقش `admin` **خودش** را لغو کند (`self_action`).
- آخرین **مدیر** سیستم (حسابی که نقش admin دارد) نمی‌تواند نقش admin را از دست بدهد
  (`last_active_admin`).
- تغییر بی‌اثر (مثلاً اعطای نقشِ موجود) تغییری نمی‌نویسد و audit هم ثبت نمی‌کند.
- ارتقای دسترسی توسط کاربر عادی: هر درخواست Server Action یا API از کاربر بدون نقش
  admin رد می‌شود و هیچ‌چیزی تغییر نمی‌کند؛ هویت عامل همیشه از session سرور است، نه از فرم.

### همزمانی و اتمیک بودن
- هر نوشتن در یک تراکنش انجام می‌شود که با `pg_advisory_xact_lock` روی یک قفل سراسری
  سریالی شده است. نقش هدف و تعداد مدیران **داخل** قفل خوانده می‌شوند.
- نوشتن، ردیف audit و تصمیم «آخرین مدیر» با هم commit یا rollback می‌شوند.
- تست «تنزل متقابل دو مدیر هم‌زمان» دقیقاً یک موفقیت می‌دهد.

### ورود و احراز هویت
- ورود فقط با ایمیل و رمز انجام می‌شود (`authenticateCredentials` در
  `src/server/authz/credentials.ts`). پاسخ شکست همیشه یکسان است.
- از مرحله ۳، حساب غیرفعال نمی‌تواند وارد شود (`disabled_at` خوانده می‌شود؛ مقایسه‌ی
  bcrypt همیشه اجرا می‌شود تا زمان‌بندی و پاسخ غیرقابل‌تمایز بمانند) و هر نشست موجود
  در درخواست بعدی رد می‌شود (`src/server/authz/account.ts`). مقدار `NULL` در
  `disabled_at` برای همه‌ی حساب‌های موجود پیش از migration برقرار است.

### Audit
| action | زمان ثبت | meta (غیرحساس) |
| --- | --- | --- |
| `admin.user.role.grant` | تغییر موفق | `targetUserId`، `role` |
| `admin.user.role.revoke` | تغییر موفق | `targetUserId`، `role` |
| `admin.user.denied` | رد توسط قواعد (آخرین مدیر، خود، نقش غیرمجاز) | `operation`، `targetUserId`، `role`، `reason` |
| `admin.access.denied` | کاربر وارد‌شده بدون نقش admin، تلاش Server Action | `operation` |

`actor` در ستون `audit_logs.user_id` و `target` در `meta` است. ایمیل، نام، رمز یا هش
هرگز در audit نوشته نمی‌شود (تست: `tests/admin-users-repo.test.ts`).

## ایجاد اولین مدیر (روش امن)

اپلیکیشن راهی برای اعطای نقش admin از رابط عمومی یا API ندارد. اولین مدیر باید توسط
اپراتور، با دسترسی کنترل‌شده و پس از بازبینی، ایجاد شود:

1. حساب عادی کاربر از مسیر ثبت‌نام عمومی ساخته شود (یا حساب موجود باشد).
2. با یک `SELECT` فقط‌خواندنی، شناسه و ایمیل حساب بررسی شود.
3. اسکریپت زیر **فقط برای بازبینی** است؛ آدرس ایمیل را جایگزین کنید، در ابزار کنترل‌شده‌ی
   دیتابیس بازبینی کنید و سپس اجرا کنید. این اسکریپت در این مخزن اجرا نشده است.

```sql
-- بازبینی قبل از اجرا. REPLACE_WITH_EMAIL را جایگزین کنید (داده‌ی شخصی؛ در git ننویسید).
BEGIN;

-- باید دقیقاً یک ردیف برگردد.
SELECT id, email FROM users WHERE email = 'REPLACE_WITH_EMAIL';

INSERT INTO user_roles (user_id, role)
SELECT id, 'admin' FROM users
WHERE email = 'REPLACE_WITH_EMAIL'
ON CONFLICT (user_id, role) DO NOTHING;

-- نتیجه را بررسی کنید؛ سپس COMMIT کنید. در غیر این صورت ROLLBACK.
SELECT u.id, u.email, r.role FROM users u
JOIN user_roles r ON r.user_id = u.id
WHERE u.email = 'REPLACE_WITH_EMAIL' AND r.role = 'admin';

COMMIT;
```

نقش در هر درخواست از DB خوانده می‌شود، پس پس از اعطا نیازی به ورود مجدد نیست؛
برای بررسی، `/admin` را باز کنید.

## تست‌ها

- `tests/admin-permissions.test.ts` — سیاست خالص: نرمال‌سازی، deny-by-default،
  نقش‌های آینده بی‌اثر.
- `tests/admin-access.test.ts` — مهمان/کاربر عادی/مدیر: `getAdminAccess`,
  `requireAdminAccess`, `RoleRepository`, فراخوانی مستقیم `GET
  /api/admin/overview` (401/403/200) و آمار واقعی.
- `e2e/admin-access.spec.ts` — دسترسی URL مستقیم در مرورگر: ریدایرکت مهمان،
  401 JSON برای مهمان، 403 صفحه و 403 JSON برای کاربر عادی.
- `tests/admin-user-policy.test.ts` — سیاست خالص نقش، اعتبارسنجی فیلتر و ترتیب.
- `tests/admin-users-repo.test.ts` — PGlite واقعی: جست‌وجو، فیلتر، ترتیب، صفحه‌بندی،
  اتمیک بودن، آخرین مدیر، تنزل هم‌زمان، audit و نبودن داده‌ی حساس.
- `tests/admin-users-access.test.ts` — Server Actions و API مستقیم برای مهمان، کاربر عادی
  و مدیر، با ورودی جعلی و تزریقی.
- `tests/auth-credentials.test.ts` — ورود با schema فعلی (رمز درست/نادرست، ایمیل
  ناشناس، ورودی خالی) و بررسی اینکه جدول `users` ستون اضافه‌ای ندارد.
- `e2e/admin-users.spec.ts` — مرورگر واقعی: مهمان، زبان‌آموز، مدیر، تغییر نقش، جلوگیری
  از تغییر نقش مدیر خودی، و نمای موبایل. مدیر تست از `scripts/e2e-seed.ts` ساخته می‌شود
  که فقط روی PGlite یکبارمصرف (`./data/e2e-pglite`) کار می‌کند و `DATABASE_URL` را رد می‌کند.

## مدیریت کاربران — مرحله ۳ (چرخه حیات حساب: فعال/غیرفعال‌سازی)

تاریخ: ۲۰۲۶-۱۲-۲۸ · وضعیت: پیاده‌سازی‌شده (این مرحله)

فعال/غیرفعال‌سازی حساب به یک ستون وضعیت نیاز دارد و عمداً جدا از مرحله‌ی نقش‌ها
پیاده‌سازی شد. حذف دائمی حساب هنوز عمداً پیاده‌سازی نشده است.

### migration
- `drizzle-pg/0002_account_disabled_at.sql`: ستون `disabled_at` (timestamp با
  timezone، **nullable**) روی `users`. `NULL` = حساب فعال (مقدار پیش‌فرض همه‌ی
  حساب‌های موجود)؛ مقدار = لحظه‌ی غیرفعال‌سازی توسط مدیر.
- معکوس‌پذیر است (`ALTER TABLE users DROP COLUMN disabled_at`) و هیچ وابستگی دیگری به آن ندارد.
- `drizzle/0004_account_disabled_at.sql`: همان تغییر برای درایور قدیمی SQLite (حفظ parity؛
  درایور زنده نیست).
- `drizzle-kit check` روی هر دو dialect بدون drift پاس می‌شود. هیچ migration روی
  دیتابیس زنده اجرا نشده است؛ `qa:db` و `qa:db:pg` (migrate + seed روی PGlite) پاس شدند.

### اجرای غیرفعال‌سازی روی درخواست‌های بعدی (بدون دستکاری توکن)
- JWT فقط شامل شناسه‌ی کاربر است و هیچ claim وضعیت ندارد؛ بنابراین یک توکن معتبر پس از
  غیرفعال‌سازی همچنان از نظر رمزنگاری معتبر است. تصمیم واقعی در هر درخواست سمت سرور
  گرفته می‌شود (`src/server/authz/account.ts → getActiveAccount`):
  `auth()` → خواندن ردیف `users` → اگر `disabled_at` ست شده باشد، دسترسی رد می‌شود.
- در نتیجه: ورود با Credentials ممکن نیست (`authenticateCredentials` همیشه همان
  مقایسه‌ی bcrypt را انجام می‌دهد و بعد نتیجه‌ی generic می‌دهد — تشخیص فعال/غیرفعال از
  نظر پاسخ و زمان ممکن نیست)، و هر نشست موجود در درخواست بعدی `401/403` می‌گیرد.
- فعال‌سازی مجدد بلافاصله دسترسی را برمی‌گرداند؛ هیچ عمل روی توکن لازم نیست.
- لایه‌ها: `getAdminAccess()` (پنل ادمین → `forbidden`)،
  `/api/progress*` (403 با `{ error: "account_disabled" }`)،
  `/api/admin/*` (403)، Server Actions در `features/{progress,quiz,personal}`
  (مانند مهمان رفتار می‌کنند: بدون ذخیره‌ی سمت سرور)، صفحات محتوای اعضا
  `/dashboard` و `/profile` (صفحه‌ی «حساب شما غیرفعال شده است» به‌جای محتوا).
- `proxy` (edge) عمداً بدون تغییر ماند: فقط حضور نشست را بررسی می‌کند؛ تصمیم
  «حساب فعال است؟» فقط سمت سرور گرفته می‌شود (proxy به DB دسترسی ندارد).

### قواعد (سیاست خالص در `src/server/authz/user-management.ts → evaluateAccountStatus`)
- غیرفعال‌سازی، فقط حسابِ **فعالِ** هدف را تغییر می‌دهد؛ فراخوانی دوباره روی حساب
  غیرفعال یک no-op است (`changed:false`، بدون ردیف audit).
- مدیر نمی‌تواند **حساب خودش** را غیرفعال کند (`self_action`).
- آخرین **مدیر فعال** سیستم غیرفعال‌سازی نمی‌شود (`last_active_admin`)؛ مدیرِ غیرفعال
  دیگر به‌عنوان «مدیر فعال» شمارش نمی‌شود.
- فعال‌سازی هیچ قاعده‌ی ردی ندارد.
- همه‌ی تصمیم‌ها داخل تراکنش و زیر همان `pg_advisory_xact_lock` انجام می‌شوند؛ شمارش
  مدیران فعال داخل قفل خوانده می‌شود. تست «تنزل هم‌زمان دو مدیر» دقیقاً یک موفقیت می‌دهد.

### Audit
| action | زمان ثبت | meta (غیرحساس) |
| --- | --- | --- |
| `admin.user.account.disable` | موفقیت | `targetUserId`، `disabled: true` |
| `admin.user.account.enable` | موفقیت | `targetUserId`، `disabled: false` |
| `admin.user.denied` | رد (self / last enabled admin) | `operation: "account.disable"`، `targetUserId`، `reason` |
| `admin.access.denied` | کاربر بدون مجوز/غیرفعال، تلاش Server Action | `operation: "user.account"` |

ایمیل، نام یا هر داده‌ی حساس در meta نوشته نمی‌شود (تست: `tests/admin-account-status.test.ts`).

### رابط مدیریت (`/admin/users` و `/admin/users/[id]`)
- ستون/نشان وضعیت «فعال/غیرفعال» در جدول و کارت‌های موبایل؛ فیلتر «وضعیت حساب»
  (همه/فعال/غیرفعال) در URL؛ صفحه‌بندی فیلتر را حفظ می‌کند.
- صفحه‌ی جزئیات: بخش «وضعیت حساب» با توضیح اثر غیرفعال‌سازی + اقدام تأیید‌محور
  «غیرفعال‌سازی/فعال‌سازی حساب» (Danger برای غیرفعال‌سازی؛ غیرفعال‌سازی خود ممنوع).
- پیام‌های نتیجه‌ی فارسی، بدون موفقیت جعلی؛ تغییر بی‌اثر، «تغییری ایجاد نشد» می‌گوید.
- API `GET /api/admin/users?status=` فیلتر وضعیت را قبول می‌کند (allowlist؛ مقدار
  ناشناخته → 400).

### تست‌ها
- `tests/admin-account-status.test.ts` — سیاست خالص، migration (default NULL)،
  رد ورود/بازیابی، اجبار نشست (guest 401 / فعال 200 / غیرفعال 403)، خود‌غیرفعال‌سازی،
  آخرین مدیر فعال، همزمانی، audit موفقیت/رد، فیلتر status، API و Server Action مستقیم.
- `tests/admin-users-repo.test.ts` / `admin-users-access.test.ts` / `admin-user-policy.test.ts`
  — به‌روز برای قرارداد جدید (ردیف `disabledAt`، فیلد `status`).
- `e2e/admin-users.spec.ts` — جریان مرورگر: غیرفعال‌سازی → عدم ورود + رد نشست موجود
  در درخواست بعدی → فعال‌سازی → دسترسی برقرار.
## مدیریت دوره‌ها (مرحله ۴)

تاریخ: ۲۰۲۶-۱۲-۲۸ · وضعیت: پیاده‌سازی‌شده (کامیت `020f642`)

### قابلیت‌ها
- **فهرست** (`/admin/courses`): جست‌وجو روی عنوان/شناسه (LIKE با escape)، فیلتر وضعیت
  انتشار (allowlist: `all|published|draft`)، ترتیب (`order|newest|oldest|title`)،
  صفحه‌بندی ۲۰تایی سمت سرور.
- **جزئیات** (`/admin/courses/[slug]`): آمار زنده دوره (ثبت‌نام‌ها، یادگیرندگان فعال،
  درس‌های کامل‌شده/در جریان، تلاش‌ها و نرخ قبولی آزمون، ارسال‌ها) — همه COUNT واقعی؛
  یافته‌های «سلامت دوره» (دوره منتشر بدون درس، اختلاف تعداد ذخیره‌شده/واقعی، ترتیب
  تکراری، پیش‌نیاز/دوره بعدی ناموجود، دوره‌ی فقط-دیتابیس، پروژه پایانی خالی)؛
  انتشار/لغو انتشار تأیید‌محور؛ جابجایی ترتیب با همسایه در یک تراکنش.
- **ساخت دوره پیش‌نویس**: نامرئی در کاتالوگ عمومی تا انتشار شود؛ ترتیب در انتهای فهرست.
- **کاتالوگ عمومی** (`/courses`, `/courses/[slug]`, صفحه اصلی، `/exercises`, `/lab`) از
  projection دیتابیسی دوره‌های منتشر (tag: `course-catalog`) می‌خواند؛ در نبود DB،
  fallback فایل‌های محتوا (وضعیت انتشار فایل‌ها) با لاگ سمت سرور.

### قواعد
- مجوزها: `admin:courses:view` برای دیدن، `admin:courses:manage` برای تغییر.
- `published` و `order_index` پس از اولین seed مالک پنل‌اند؛ re-seed آن‌ها را پاک نمی‌کند.
- نوشتن‌ها یک تراکنش + `pg_advisory_xact_lock` مشترک؛ ردیف audit همراه همان تراکنش.
- حذف دوره عمداً پیاده نشده است (حذف آبشاری ردیف‌های پیشرفت/آزمون/ارسال طراحی جدا می‌خواهد).

### Audit
| action | زمان ثبت | meta (غیرحساس) |
| --- | --- | --- |
| `admin.course.create` | ساخت پیش‌نویس | `courseSlug`، `published: false` |
| `admin.course.publish` / `admin.course.unpublish` | تغییر وضعیت (changed) | `courseSlug`، `published` |
| `admin.course.move` | جابجایی ترتیب | `courseSlug`، `direction` |
| `admin.course.denied` | رد (یافت نشد/slug تکراری) | `operation`، `courseSlug`، `reason` |

### تست‌ها
- `tests/course-admin.test.ts` — پارس/اعتبارسنجی، health evaluation، ساخت پیش‌نویس،
  انتشار/لغو انتشار با دیده‌شدن/ناپدیدشدن از کاتالوگ، no-op بدون audit، ترتیب،
  مجوزها و Server Actions (`confirm=yes` الزامی).
- `e2e/admin-courses.spec.ts` — جریان مرورگر: ساخت → پیش‌نویس → انتشار → دیده‌شدن
  عمومی → لغو انتشار → ناپدیدشدن (CI).

## استودیو محتوا (مرحله ۵): درس‌ها و تمرین‌ها به‌عنوان موجودیت دیتابیس

تاریخ: ۲۰۲۶-۱۲-۲۸ · وضعیت: پیاده‌سازی‌شده

### چرا
تا پیش از این مرحله، درس‌ها/تمرین‌ها فقط از فایل‌های محتوا می‌آمدند و پنل نمی‌توانست
آن‌ها را ویرایش یا انتشار/لغو انتشار کند. اکنون `lessons.status` و `exercises.status`
(`published` پیش‌فرض؛ `draft` برای پیش‌نویس) و جدول `content_revisions` (عکس لحظه‌ای
محتوای **پیش از هر تغییر**) وجود دارند (`drizzle-pg/0003_content_studio.sql`؛ parity
درایور قدیمی در `drizzle/0005_content_studio.sql`).

### قابلیت‌ها
- **هاب** (`/admin/content`): شمارش زنده درس‌ها/تمرین‌ها و پیش‌نویس‌ها.
- **فهرست‌ها** (`/admin/content/lessons`, `/admin/content/exercises`): جست‌وجو
  (عنوان/شناسه)، فیلتر دوره و وضعیت، صفحه‌بندی ۲۰تایی؛ مجوز `admin:content:view`.
- **ویرایش کامل درس**: عنوان، ترتیب، مدت، متن مارک‌داون، چرا-مهم-است، پیش‌نیازها،
  نکات کلیدی و راهنمای گیر افتادن (هر خط یک مورد)، اشتباه‌های رایج به‌صورت JSON
  (`[{mistake, why, fix}]` با اعتبارسنجی شکل)، مثال‌های کد اول/دوم (زبان، کد، عنوان،
  توضیح، `expectedOutput`، `outputPreview`، `previewHtml`)، اشاره به درس بعدی و
  درس/دوره مرتبط.
- **ویرایش کامل تمرین**: عنوان، توضیح، زبان/سطح/دشواری (allowlist)، گام‌های حل،
  کد شروع، راهنمای نتیجه و راهنمای اضافه، فلگ اجرای مرورگری.
- **تاریخچه بازبینی**: هر ذخیره و هر تغییر وضعیت، نسخه پیشین را **در همان تراکنش**
  در `content_revisions` ثبت می‌کند (همراه ردیف audit). صفحه‌ی ویرایش، فهرست
  بازبینی‌ها را نشان می‌دهد و بازگردانی به هر نسخه ممکن است؛ بازگردانی نیز اول
  نسخه‌ی جاری را ثبت می‌کند تا همیشه برگشت‌پذیر باشد.
- **انتشار/لغو انتشار** تأیید‌محور؛ انتشار فوراً روی سایت عمومی اعمال می‌شود
  (`updateTag("content-studio")` در Server Action + `revalidatePath`).

### قرارداد projection عمومی
- `/learn/[courseSlug]/[lessonSlug]`، صفحه دوره، `/exercises` و `/lab` فقط درس‌ها/
  تمرین‌های `published` (و متعلق به دوره‌ی منتشرشده) را نمایش می‌دهند؛ در صورت
  خطای DB، fallback فایل‌های محتوا با لاگ سمت سرور (هرگز state ساختگی).
- اعتبارسنجی ارسال تمرین در سمت سرور (`exercise-validation`) نیز فقط از projection
  منتشرشده می‌خواند؛ پیش‌نویس‌ها/لغوانتشارشده‌ها از چک عبور نمی‌کنند.
- تمرین‌های جاسازی‌شده‌ی داخل درس فقط‌خواندنی‌اند (از همین ویرایشگر درس).
- مالکیت تمرین (دوره/درس) در UI تغییر نمی‌کند؛ تغییر مالکیت = تمرین جدید + لغو
  انتشار تمرین قبلی.

### چرخه انتشار (Draft → Review → Approved → Published)
وضعیت هر درس/تمرین یکی از چهار مقدار است و گذارها فقط از مسیر مجاز انجام می‌شوند
(`CONTENT_STATUS_TRANSITIONS` در `src/server/repositories/types.ts`؛ اعتبارسنجی
داخل همان تراکنش نوشتن — گذار نامجاز `invalid_transition` برمی‌گرداند):

| گذار | عملیات | مجوز لازم |
| --- | --- | --- |
| `draft → in_review` | `submit_review` (ارسال برای بازبینی) | `admin:content:manage` (نویسنده) |
| `in_review → approved` | `approve` (تأیید بازبین) | `admin:content:review` (بازبین) |
| `in_review → draft` | `reject` (رد بازبینی) | `admin:content:review` (بازبین) |
| `approved → published` | `publish` (انتشار) | `admin:content:review` (بازبین) |
| `approved → draft` | `revise` (بازگشت برای بازبینی مجدد) | `admin:content:manage` (نویسنده) |
| `published → draft` | `unpublish` (لغو انتشار) | `admin:content:manage` (نویسنده) |

- تفکیک نقش‌ها: نویسنده (`content:manage`) محتوا را ویرایش و ارسال می‌کند ولی
  **نمی‌تواند منتشر کند**؛ بازبین (`content:review`) تأیید/رد/انتشار می‌کند ولی
  **نمی‌تواند ویرایش کند**. نقش `reviewer` فقط tier بازبینی را دارد؛
  `content_manager`/`admin`/`super_admin` هر دو tier را دارند (مدیر)؛
  `instructor` فقط‌خواندنی است. انتشار مستقیم از پیش‌نویس حتی برای مدیر مجاز نیست.
- هر گذار، snapshot پیش از تغییر + ردیف audit را در همان تراکنش ثبت می‌کند؛
  تغییر بی‌اثر (همان وضعیت) هیچ snapshot/audit جدیدی نمی‌سازد.

### قواعد
- مجوزها: `admin:content:view` برای دیدن، `admin:content:manage` برای ویرایش/ارسال،
  `admin:content:review` برای تأیید/رد/انتشار (جدول بالا).
- ورودی‌ها فقط در سرور اعتبارسنجی می‌شوند: slug مطابق `^[a-z0-9][a-z0-9-]{0,118}[a-z0-9]$`،
  سقف طول برای همه‌ی فیلدها، زبان/سطح/دشواری از allowlist، JSON اشتباه‌ها با
  اعتبارسنجی شکل، اعداد با bounded int. فرم کلاینت هیچ‌چیزی را معتمد نمی‌سازد.
- نوشتن‌ها یک تراکنش + همان `pg_advisory_xact_lock` سراسری؛ ردیف audit و snapshot
  همراه همان تراکنش. تغییر بی‌اثر (patch بدون تفاوت) هیچ بازبینی/audit جدیدی نمی‌سازد.
- seed محتوا (`db:seed`) ستون‌های `status` را لمس نمی‌کند؛ انتشار/لغو انتشار ادمین
  با re-seed حفظ می‌شود.

### Audit
| action | زمان ثبت | meta (غیرحساس) |
| --- | --- | --- |
| `admin.lesson.create` / `admin.exercise.create` | ساخت پیش‌نویس | `courseSlug`/`lessonSlug`/`exerciseSlug` |
| `admin.lesson.update` / `admin.exercise.update` | تغییر واقعی (changed) | شناسه‌ها + فهرست فیلدهای تغییرکرده (`changed`) |
| `admin.lesson.submit_review` / `.approve` / `.reject` / `.publish` / `.revise` / `.unpublish` | هر گذار چرخه انتشار (changed) | شناسه‌ها، `from`، `status` |
| `admin.exercise.submit_review` / `.approve` / `.reject` / `.publish` / `.revise` / `.unpublish` | هر گذار چرخه انتشار (changed) | `exerciseSlug`، `from`، `status` |
| `admin.lesson.rollback` / `admin.exercise.rollback` | بازگردانی به بازبینی | شناسه‌ها، `restoredFrom` |

### migration
- `drizzle-pg/0003_content_studio.sql`: `ALTER TABLE lessons/exercises ADD COLUMN
  status text NOT NULL DEFAULT 'published'` + `CREATE TABLE content_revisions`
  (`entity_type`, `entity_key`, `snapshot` text/JSON, `note`, `actor_id` → users
  `ON DELETE SET NULL`, `created_at`) + ایندکس
  `content_revisions_entity_idx (entity_type, entity_key, created_at)`.
- additive و برگشت‌پذیر (DROP COLUMN / DROP TABLE)؛ داده‌ی موجود `published` می‌شود.
- هیچ migration روی دیتابیس زنده اجرا نشده است؛ `qa:db`/`qa:db:pg` و
  `drizzle-kit check` (هر دو dialect) پاس‌اند.

### تست‌ها
- `tests/content-studio.test.ts` — پارس/اعتبارسنجی (patchها، JSON اشتباه‌ها،
  چک‌باکس runnerAvailable)، فهرست/جزئیات با داده‌ی واقعی seed، ساخت پیش‌نویس +
  snapshot + audit، ویرایش با snapshot و no-op بدون نوشتن، انتشار/لغو انتشار با
  دیده‌شدن/ناپدیدشدن از projection عمومی، بازگردانی (با snapshot نسخه‌ی جاری)،
  مجوزها، Server Actions (`confirm=yes` الزامی، learner رد می‌شود).
- `e2e/admin-content.spec.ts` — جریان مرورگر: ساخت پیش‌نویس درس → دیده‌نشدن عمومی
  (404) → انتشار → دیده‌شدن → لغو انتشار → 404 دوباره؛ هاب و فهرست‌ها با داده‌ی
  واقعی (CI).

## مرحله ۶ — RBAC کامل، گزارش‌ها، امنیت و تنظیمات

تاریخ: ۲۰۲۶-۱۲-۲۸ · وضعیت: پیاده‌سازی‌شده

### مجوزهای جدید و نگاشت (منبع: `src/server/authz/permissions.ts`)
مجوزهای جدید نسبت به مراحل قبلی: `admin:blog:manage`، `admin:blog:review`،
`admin:blog:moderate`، `admin:settings:manage`، `admin:roles:manage`. `admin:users:manage`
همچنان مدیریت نقش‌های staff (غیر از `admin`) را می‌دهد؛ نقش `admin` فقط با
`admin:roles:manage` (super_admin) تغییر می‌کند. `isAdmin()` برای `admin` و
`super_admin` درست برمی‌گرداند (super_admin superset است)؛ ورود به زیردرخت
`/admin` فقط با `admin:access` ممکن است.

### گزارش‌ها (`/admin/reports`) — منبع هر عدد
از `AdminRepository.getReportsSnapshot()` (هر دو درایور) می‌آید:
- سری‌های روزانه‌ی ۱۴ روز اخیر (روزهای UTC) برای `users.created_at`،
  `enrollments.enrolled_at`، `lesson_progress.completed_at` (وضعیت `completed`) —
  باکت‌بندی در JS روی ردیف‌های بازه‌ی ۱۴روزه (هم‌درایور PostgreSQL/SQLite، دقیق).
- روزهای بدون رکورد **صفر** می‌شوند (توسعه‌ی پنجره در سرویس، نه داده‌ی ساختگی).
- «۵ دوره برتر بر اساس ثبت‌نام»: `COUNT` با `GROUP BY courses.id` روی `enrollments`.
- جمع بازه و زمان تولید نیز نمایش داده می‌شود؛ هیچ ردیف تکی کاربر نمایش داده نمی‌شود.
- مجوز: `admin:reports:view` (admin، super_admin، analyst).

### امنیت (`/admin/security`) — نمای audit_logs
- `AuditRepository.list({ actionPrefix, page, perPage })` در هر دو درایور: جدیدترین اول،
  صفحه‌بندی ۲۵تایی، `leftJoin users` فقط برای نام بازیگر (بدون ایمیل)، متا JSON
  با parse دفاعی (نامعتبر → «—»).
- فیلتر `action` فقط `^[a-z0-9._-]{1,64}$`؛ در ریپو دوباره wildcardهای LIKE حذف می‌شوند.
- مجوز: `admin:security:view` (admin، super_admin). صفحه **خواندنی** است.
- نشست‌ها stateless JWT‌اند؛ تک‌تک قابل لیست/ابطال نیستند. غیرفعال‌سازی حساب
  (مرحله ۳) آنی اثر می‌کند. این محدودیت در متن صفحه هم نوشته شده است.
- ایندکس جدید `audit_logs_created_at_idx` برای همین کوئری (migration 0004/0006).

### تنظیمات (`/admin/settings`) — ماژول واقعی `site_settings`
- جدول جدید `site_settings` (migration `drizzle-pg/0004_site_settings.sql`؛
  parity درایور قدیمی `drizzle/0006_site_settings.sql`): `id uuid PK
  (gen_random_uuid())`، `key` یکتا، `value` متن JSON، `updated_by` (FK users، SET NULL)،
  `updated_at`.
- فقط کلیدهای تعریف‌شده در `src/server/services/settings.ts` خوانده/نوشته می‌شوند؛
  کلید ناشناخته پیش از هر نوشتنی رد می‌شود.
  - `site.registration.open` (boolean، پیش‌فرض `true`، عمومی): `/api/register` و
    register server action در صورت `false` با 403 «ثبت‌نام موقتاً بسته شده است» رد می‌شوند.
  - `site.announcement.banner` (string، پیش‌فرض «»، حداکثر ۲۸۰ نویسه، عمومی): در
    layout ریشه به‌صورت **متن خام (React-escaped)** بالای هدر نمایش داده می‌شود؛ خالی = بدون اعلان.
- خواندن staff با `admin:settings:view`؛ نوشتن فقط با `admin:settings:manage` (super_admin)
  — هم در صفحه (دکمه‌های غیرفعال + توضیح) و هم در Server Action و سرویس (enforce واقعی).
- نوشتن = یک تراکنش + همان `pg_advisory_xact_lock` سراسری؛ تغییر مقدار واقعی →
  upsert + یک ردیف audit با `{keys:[…]}` (هرگز مقادیر)؛ **بدون تغییر واقعی → هیچ نوشته/auditی**.
- خواندن عمومی فقط همان two کلید عمومی را می‌دهد و هر خطای ذخیره‌سازی را با default
  پوشش می‌دهد (سایت عمومی هرگز به خاطر این جدول 5xx نمی‌شود). کش عمومی با تگ
  `site-settings` (`updateTag` پس از هر تغییر موفق).
- **هرگز secret در این جدول** — مقدارها رمزگذاری برنامه‌ای نمی‌شوند؛ در صفحه هم هشدار داده شده است.

### تست‌ها (افزوده‌های مرحله ۶)
- `tests/admin-permissions.test.ts` — ماتریس کامل نقش→مجوز (شامل least-privilege و عدم
  مجوزهای super_admin-only برای admin).
- `tests/admin-user-policy.test.ts` — allowlist گسترش‌یافته‌ی نقش‌های قابل اعطا
  (super_admin استثنا) و فیلتر نقش در فهرست کاربران.
- `tests/admin-users-access.test.ts` — staff roles واقعاً قابل اعطا هستند؛ `admin`
  فقط با super_admin اعطا/لغو می‌شود؛ self-revoke و last-admin همچنان برقرارند.
- `tests/admin-access.test.ts` — ورود به پنل برای همه‌ی staff roles؛ نقش ناشناخته همچنان رد.
- `tests/admin-settings.test.ts` — parse/validate، گیت مجوز، no-op بدون audit، audit تک
  ردیف در تغییر واقعی، گیت ثبت‌نام (true/false/true)، خواندن merged برای staff view.
- `tests/admin-reports.test.ts` — `fillDailySeries` (تکمیل پنجره + صفرها + clamp)،
  شکل snapshot زنده، گیت `admin:reports:view`، پارس/اعتبارسنجی query امنیت، لیست
  audit (جدیدترین اول، فیلتر پیشوند، نام بازیگر).
- `tests/postgres-migrations.test.ts` — ۲۲ جدول (شامل `blog_*` و `notifications`).
- `tests/blog.test.ts` — ۲۱ تست یکپارچه‌ی فاز ۳: اعتبارسنجی ورودی، upsert پروفایل،
  قیف draft→pending→published، قوانین رؤیت، feedها (latest/popular/foryou با
  fallback)، لایک/فالو/کامنت + شمارش در همان تراکنش، اعلان‌ها، صف گزارش و
  resolution/dismiss با audit، rate limiting.

### migrationهای مرحله ۶
- `drizzle-pg/0004_site_settings.sql` / `drizzle/0006_site_settings.sql`: جدول
  `site_settings` + ایندکس یکتای key + `audit_logs_created_at_idx`. Additive؛ هیچ
  داده‌ی موجودی لمس نمی‌شود؛ روی دیتابیس زنده اجرا نشده است.

### migrationهای فاز ۳
- `drizzle-pg/0005_blog.sql` / `drizzle/0007_blog.sql`: جدول‌های `blog_profiles`،
  `blog_posts`، `blog_post_likes`، `blog_follows`، `blog_comments`،
  `blog_reports`، `notifications` + ایندکس‌ها. Additive؛ هیچ داده‌ی موجودی
  لمس نمی‌شود؛ روی دیتابیس زنده اجرا نشده است.
