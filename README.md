# CodeNova (کدنوا)

پلتفرم فارسی یادگیری برنامه‌نویسی: درس قدم‌به‌قدم + آزمایشگاه کد زنده + پیشرفت پایدار.

## اجرا

### پیش‌نیاز
- Node.js LTS (≥20)
- npm

### نصب و توسعه
```bash
npm install          # predev/prebuild به‌طور خودکار فونت‌های محلی را کپی می‌کنند
cp .env.example .env # سپس AUTH_SECRET را با `openssl rand -base64 32` پر کن
npm run dev
```

اپ روی `http://localhost:3000` اجرا می‌شود.

### دیتابیس
- **PostgreSQL** دیتابیس اصلی است (Drizzle ORM). یک URL برای همه محیط‌ها:
  Aiven، Render، Supabase یا یک سرور محلی.
  ```bash
  DATABASE_URL="postgresql://user:pass@host:5432/db"   # بدون پارامتر sslmode
  DB_SSL=true DB_SSL_CA="<ca.pem>"                      # TLS فقط با این متغیرها
  npm run db:migrate   # ساخت/به‌روزرسانی همه جدول‌ها (drizzle-pg/, idempotent)
  npm run db:verify    # بررسی read-only سلامت schema (جدول‌ها/ایندکس‌ها/NovaVerse)
  npm run db:seed      # درج محتوای دوره/درس/تمرین از src/content (idempotent)
  npm run db:status    # بررسی اتصال + گزارش کامل schema (read-only)
  ```
- **استارت production خودش migration را اجرا می‌کند:** `npm run start` ابتدا
  `prestart` را اجرا می‌کند → `db:migrate` → `db:verify` → کپی فونت → `next start`.
  اگر دیتابیس در دسترس نباشد یا schema ناقص بماند، سرویس با exit code غیرصفر بالا
  نمی‌آید و در لاگ بلوک `STARTUP ABORTED` چاپ می‌شود (جزئیات در
  [DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- **بدون هیچ تنظیمی برای توسعه محلی:** اگر `DATABASE_URL` خالی باشد، موتور
  PostgreSQL درون‌فرآیندی (PGlite) با داده در `data/pglite` استفاده می‌شود —
  همان SQL، همان migrationها، بدون نیاز به نصب سرور.
- **مسیرهای قدیمی که حفظ شده‌اند:** SQLite (`DB_DRIVER=sqlite`، فایل
  `data/codenova.db` + `drizzle/`) فقط برای rollback و منبع import؛ و
  Prisma/MySQL در `prisma/` فقط به‌عنوان مرجع (در زمان اجرا استفاده نمی‌شود).
- لایه داده پشت `src/server/repositories/types.ts` است، پس تغییر درایور هیچ
  تغییری در UI/اکشن‌ها ایجاد نمی‌کند.
- سلامت دیتابیس: `GET /api/health` — read-only، پاسخ حداقلی
  (`ok`/`reachable`)، 200 سالم / 503 خراب. جزئیات فقط در لاگ سرور و
  `npm run db:status`.
- seeding خودکار فقط برای موتور محلی روشن است؛ روی PostgreSQL با
  `npm run db:seed` انجام می‌شود (`DB_AUTO_SEED` پیش‌فرض `false`).
- مهاجرت داده قدیمی + مراحل Aiven/Render: `docs/MIGRATION_SQLITE_TO_POSTGRES.md`
  و `docs/DEPLOYMENT.md`.

### احراز هویت
NextAuth (Auth.js) v5 — Credentials provider با هش `bcryptjs` و session
JWT. صفحات `/login` و `/register` واقعی‌اند؛ ثبت‌نام از
`POST /api/register` و ورود از endpoint استاندارد NextAuth انجام می‌شود.
`/dashboard` و `/profile` توسط `src/proxy.ts` محافظت می‌شوند (مهمان →
redirect به login). کاربران مهمان بدون حساب هم می‌توانند یاد بگیرند —
پیشرفتشان در localStorage می‌ماند و بعد از ثبت‌نام/ورود به‌صورت خودکار
با دیتابیس merge می‌شود.

### بیلد تولید
```bash
npm run build   # کاملاً آفلاین: فونت‌ها محلی‌اند (بدون fonts.googleapis.com)
```

## قابلیت‌ها
- onboarding اختیاری و قابل رد کردن (`/onboarding`): آزمون تعیین سطح قطعی و ثابت
  (۱۲ سؤال چهارگزینه‌ای؛ امتیازدهی سمت سرور) + اهداف/علاقه‌ها/زمان هفتگی — همه
  خصوصی و فقط نزد خودت
- «مسیر یادگیری» (`/path`): مسیرهای گلچین‌شده‌ی فارسی با موتور قطعی و توضیح‌پذیر —
  وضعیت هر دوره (تکمیل/رد‌شده/در حال یادگیری/آماده/قفل) فقط از پیشرفت و «این را
  بلدم» حساب می‌شود؛ رد کردن دوره فقط پیش‌نیاز را آزاد می‌کند، نه XP/تکمیل را
- جست‌وجوی سراسری (`/search`): تمام‌متن PostgreSQL با نرمال‌سازی فارسی/عربی —
  دوره‌ها، درس‌ها، مسیرهای یادگیری، پروژه‌های پایانی، مقاله‌های وبلاگ و نویسندگان
- اعلان‌ها (`/notifications`): ترجیحات per-category (in-app + Web Push)، اشتراک
  Web Push با `/sw.js` (نیازمند VAPID در production)، دسته‌ی امنیتی همیشه روشن
- تم تیره + accent سبز/بنفش + glass/glow/grain
- انیمیشن با `framer-motion` (reveal، stagger، شمارنده، scroll progress)
- سیستم پیشرفت local-first با sync سمت سرور برای کاربران لاگین‌شده:
  صفحه دوره، صفحه درس، داشبورد، تمرین‌ها
- آزمایشگاه `/lab`: Monaco، حالت‌های HTML/CSS/JS/HTML+CSS، اجرای زنده با
  debounce + دکمه اجرای فوری و میانبر Ctrl/Cmd+Enter، کنسول و خطاهای runtime از iframe با
  postMessage، ذخیره خودکار draft، حالت تمرین با starter code و بررسی ساده؛
  «کپی کد برای Nova» کد فعلی را برای تحلیل پیچیدگی/خوانایی به Nova Code می‌برد
- streak روزهای پیوسته با تاریخ محلی (بدون باگ UTC)
- مأموریت‌های روزانهٔ داشبورد (`src/features/gamification/missions.ts`): اهداف امروز
  (حضور، درس، تمرین، آزمون، یادداشت/نشانه) که فقط از فعالیت واقعی ثبت‌شده پر می‌شوند،
  پیشنهاد قدم بعدی، رتبه‌بندی شواهدبنیاد تمرین‌های پیشنهادی (دورهٔ فوکوس، درس بازشده،
  آزمون ناموفق)، و نوار ریتم ۷ روز اخیر در پروفایل
- Nova AI (`/nova` + `/api/nova` + پنل درس): هاب مستقل با شش ابزار
  Tutor/Code/Path/Quiz/Insights/Feedback روی موتور داخلی قاعده‌محور — بدون
  نیاز به API خارجی. بازیابی (Retrieval) روی درس‌ها/تمرین‌ها/مفاهیم/مقالات
  کدنوا با TF-IDF و نمایش منبع + امتیاز ارتباط و اطمینان، توضیح سه‌سطحی
  Tutor، تحلیل پیچیدگی/خوانایی کد با جریمه‌های شفاف، تخمین تسلط موضوعی با
  فرمول منتشرشده. زنجیرهٔ Provider (اولویت، خاموش/روشن، Timeout، Fallback)
  برای اتصال آیندهٔ API سمت سرور آماده است؛ بدون کلید، فقط موتور داخلی کار
  می‌کند و در UI هم همین‌طور معرفی می‌شود. محافظت Prompt Injection،
  redaction اطلاعات حساس، quota per-minute/daily
- پروژه‌ها و Portfolio (`/projects`, `/portfolio`): milestones، وضعیت پیشرفت،
  کنترل عمومی/خصوصی، اعتبارسنجی لینک repository، مالکیت محدود به صاحب (ضد IDOR)
- گواهی‌نامه‌ها (`/certificates`, `/certificates/verify/[code]`): صدور فقط پس از
  تکمیل واقعی دوره، کد یکتا، صفحه اعتبارسنجی عمومی + QR، خروجی قابل چاپ
- Nova Blog (`/blog`): رسانهٔ فناوری + بخش اجتماعی در یک صفحه —
  ۲۵ مقالهٔ تحریریهٔ فارسی (`src/content/blog-articles`، با دسته/برچسب/
  منابع رسمی/جلد اختصاصی، seed ایدمپوتنت با `kind='editorial'` و برچسب
  «رسانهٔ کدنوا») در کنار نوشته‌های جامعه (`kind='community'`) که پس از
  بازبینی منتشر می‌شوند. صفحهٔ مقاله: جلد، فهرست مطالب چسبان با scroll-spy،
  نشانگر پیشرفت مطالعه، زمان مطالعه، اشتراک‌گذاری، منابع، مقالات مرتبط و
  JSON-LD. فیلتر دسته و جست‌وجوی درون‌بلاگ؛ feedهای For You/Latest/Popular،
  دنبال‌کردن، لایک، کامنت و پاسخ، گزارش محتوا، اعلان دنبال‌کننده جدید
- NovaVerse (`/novaverse`): دنیای پیشرفت روی همان فعالیت بررسی‌شده — نقشهٔ جهان با
  دروازه‌های سطح/مهارت، مأموریت روزانه/هفتگی/داستانی/فصلی، شاخه‌های مهارتی،
  باس‌های چندمرحله‌ای (کد واقعی در آزمایشگاه با ارزیابی سرور + آزمون پایان دوره)،
  دستاوردهای یک‌بار‌مصرف، فروشگاه صرفاً ظاهری، لیگ هفتگی با گروه‌بندی منصفانه و
  ناشناس‌بودن پیش‌فرض، دوستان/دوئل/گروه، مربی قاعده‌محور با شواهد شفاف و فصل‌های
  ۸ هفته‌ای. دفتر XP یکتا در `novaverse_xp_events`، سقف روزانه داخل تراکنش،
  kill switch با `NOVAVERSE_ENABLED=false` — جزئیات: `docs/NOVAVERSE.md`
- PWA: manifest + Service Worker نسخه‌دار (`codenova-v3`) با offline fallback
  (`/offline`)؛ پاسخ‌های `no-store`/`private` هرگز کش نمی‌شوند
- SEO: `/sitemap.xml` (در زمان درخواست؛ درخت دوره/درس از فایل‌های محتوا +
  پست‌های منتشرشده وبلاگ با fallback ایمن) و `/robots.txt`؛ صفحات خطای
  استاندارد 404/500 هماهنگ با Design System
- Content Studio با چرخه انتشار Draft → Review → Approved → Published و تفکیک
  مجوز نویسنده/بازبین/مدیر (docs/ADMIN.md)
- زبان طراحی «Soft Liquid Glass» (`src/app/globals.css` + `design-system.css`):
  سطوح مشترک (`.surface-card`/`.gradient-card`/`.liquid-glass`/`.liquid-card`)،
  دکمه‌ها و ورودی‌های کاملاً گرد (`.liquid-action` برای کنترل‌های خام)،
  شعاع‌های نرم هماهنگ در کل صفحات و حالت‌های بارگذاری مشترک بر پایهٔ کامپوننت `Skeleton`،
  هاور کنترل‌شده فقط روی دستگاه دارای هاور واقعی، انیمیشن fade-up محدود، و
  احترام کامل به `prefers-reduced-motion` در تم روشن و تاریک
- جست‌وجوی سراسری `/search`: دوره، درس، تمرین (از کاتالوگ منتشرشده)، مسیر، پروژه،
  مقاله و نویسنده با فیلتر نوع و جست‌وجوهای پیشنهادی؛ کارت «پرسش از Nova»
  عبارت را از پیش پر می‌کند (بدون ارسال خودکار). اعلان‌ها فیلتر همه/خوانده‌نشده/
  خوانده‌شده دارند و داشبورد مدیریت لینک سریع ماژول‌ها را فقط بر اساس مجوز واقعی نشان می‌دهد

## خارج از محدوده (عمداً)
- پرداخت/اشتراک واقعی (pricing فعلاً mock خواهد بود)
- runner ایزوله برای اجرای کد نامطمئن (هشدار در docs/SECURITY.md)
- provider خارجی LLM: اختیاری است و بدون API Key همه‌چیز با موتور داخلی کار می‌کند
- Web Push در production نیازمند کلیدهای VAPID است (بدون آن، اعلان in-app کامل کار می‌کند)

## ساختار کلیدی
- `src/app`: routeها (marketing، auth، learn، lab، dashboard، novaverse، api)
- `src/components`: UI، layout، learning
- `src/features/progress`: store کلاینت + hooks + server actions + sync
- `src/server`: repositories، services (لایه منطق سمت سرور)
- `src/db`: اسکیمای PostgreSQL (`schema.pg.ts`)، اتصال/health (`pg.ts`)، seed؛
  فایل‌های SQLite (`schema.ts`, `client.ts`) به‌عنوان مسیر قدیمی باقی مانده‌اند
- `drizzle-pg/`: migrationهای PostgreSQL؛ `drizzle/`: migrationهای SQLite (قدیمی)
- `src/content`: منبع حقیقت دوره‌ها/درس‌ها/تمرین‌ها (type-safe)
- `prisma/`: مرجع MySQL (اجرا نمی‌شود؛ فقط برای مراجعه/rollback)
- `docs/`: ARCHITECTURE, DATABASE, DEPLOYMENT, MIGRATION_SQLITE_TO_POSTGRES, SECURITY, PRODUCT, ROADMAP

## تست
```bash
npm test          # vitest: ۴۴۶ تست (repository، migration، import، grading، streak، stats + missions، search + exercises، learning، notifications، nova-ai + super-upgrade، blog editorial، projects، certificates، content studio lifecycle، permissions)
npm run e2e       # Playwright: chromium + firefox + webkit (مرورگرها را با npm run e2e:install نصب کن)
npm run typecheck
npm run lint
npm run build
npm run qa:db:pg  # migration + seed روی PostgreSQL درون‌فرآیندی
npm run qa:content && npm run qa:quizzes
```

تست‌های دیتابیس به‌طور پیش‌فرض روی موتور PostgreSQL درون‌فرآیندی (PGlite)
اجرا می‌شوند و **همان** SQL تولید را می‌سنجند. برای اجرا روی سرور واقعی:

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codenova_test npm test
```

هیچ تستی نباید روی دیتابیس production اجرا شود.

## هشدار امنیتی
sandbox iframe برای آموزش و دمو مناسب است، اما برای اجرای کد نامطمئن در
محیط واقعی کافی نیست (docs/SECURITY.md).
