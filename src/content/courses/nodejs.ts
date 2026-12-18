import { defineLessons } from "./shared";

export const nodeLessons = defineLessons("nodejs", [
  {
    slug: "nodejs-runtime-and-npm",
    title: "Node.js، محیط اجرا و npm",
    durationMinutes: 17,
    whyItMatters: "JavaScript فقط در مرورگر نیست. Node.js همان زبان را در سمت سرور اجرا می‌کند و امکان ساخت ابزار خط فرمان، سرویس HTTP و پردازش فایل را می‌دهد؛ فهم محیط اجرا مانع استفاده اشتباه از APIهای مرورگر در سرور می‌شود.",
    prerequisites: "JavaScript پایه، تابع، object و Promise را بشناس؛ کد Node.js در Lab فعلی اجرا نمی‌شود و فقط نمایش داده می‌شود.",
    content: `Node.js محیط runtime برای اجرای JavaScript خارج از مرورگر است. زبان پایه همان JavaScript است، اما APIهایی مثل \`document\` و \`window\` مخصوص مرورگرند. در Node به ماژول‌هایی مثل \`fs\` برای فایل و \`http\` برای شبکه دسترسی داری.

Node را در ترمینال با \`node --version\` بررسی می‌کنی و فایل را با \`node app.js\` اجرا می‌کنی. npm مدیر بسته رایج Node است: package.json نام پروژه، وابستگی‌ها و دستورهای قابل‌تکرار را نگه می‌دارد. فایل lock نسخه دقیق درخت وابستگی را ثبت می‌کند.

اسکریپت npm زیر scripts تعریف می‌شود و با \`npm run <name>\` اجرا می‌شود. برای نصب یک پروژه موجود، \`npm ci\` از lockfile استفاده می‌کند و برای نصب تازه معمولاً \`npm install\` به‌کار می‌رود. دستورهای اجرا را فقط از منبع قابل‌اعتماد بگیر؛ package ممکن است script نصب داشته باشد.

Node.js با بسته‌های npm یکسان نیست. خود runtime ابزارهای داخلی دارد و پکیج ثالث را فقط در صورت نیاز اضافه کن. نسخه Node پروژه را با فایل پیکربندی یا engines مستند کن تا اعضای تیم با محیط سازگار کار کنند.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — اجرای فایل در Node",
      explanation: "process نسخه runtime را می‌خواند و console در ترمینال خروجی می‌دهد؛ DOM مرورگر در این محیط وجود ندارد.",
      code: `// process اطلاعات محیط اجرای Node را در دسترس می‌گذارد
console.log("نسخه Node:", process.version);
console.log("پوشه کاری:", process.cwd());`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — مدل scriptهای package.json",
      explanation: "کد یک object نمایشی برای درک ساختار scripts است؛ فایل package.json واقعی JSON است و کامنت داخل آن نمی‌گذاریم.",
      code: `const projectConfig = {
  name: "learning-service",
  scripts: {
    start: "node src/server.js",
    test: "node --test",
  },
  engines: { node: ">=22" },
};

// فرمان‌ها را پیش از ثبت در package.json مرور می‌کنیم
console.log(projectConfig.scripts.start);`,
    },
    mistakes: [
      { mistake: "در Node به document یا window دسترسی می‌گیرند.", why: "این objectها APIهای مرورگرند و runtime سرور DOM پیش‌فرض ندارد.", fix: "از APIهای Node برای فایل/شبکه استفاده کن یا کد مرورگر را در محیط مرورگر نگه دار." },
      { mistake: "package-lock.json را حذف می‌کنند تا نصب سریع‌تر شود.", why: "نسخه‌های دقیق وابستگی از دست می‌رود و نصب همکاران یا CI ممکن است متفاوت شود.", fix: "lockfile را همراه package.json نسخه‌بندی و در CI از npm ci استفاده کن." },
      { mistake: "هر پکیج را بدون بررسی اضافه می‌کنند.", why: "وابستگی تازه سطح حمله، حجم نصب و پیچیدگی نگهداری را افزایش می‌دهد.", fix: "نیاز واقعی، نگهداری، مجوز و ریسک وابستگی را پیش از نصب بررسی کن." },
    ],
    keyPoints: ["Node.js JavaScript را خارج از مرورگر اجرا می‌کند.", "APIهای Node مثل fs و http جایگزین DOM نیستند.", "package.json وابستگی‌ها و اسکریپت‌های قابل‌تکرار را تعریف می‌کند.", "lockfile را نگه دار و برای نصب تکرارپذیر از npm ci استفاده کن."],
    exercises: [
      {
        title: "فایل اطلاعات runtime",
        description: "فایل JavaScriptای بنویس که نسخه Node و مسیر کاری را با برچسب فارسی در ترمینال نشان دهد.",
        starterCode: `// اطلاعات محیط Node را با process بخوان
console.log("نسخه:", process.version);`,
        expectedHint: "دو مقدار از process در ترمینال چاپ شوند و از window/document استفاده نشود.",
        steps: ["برای نسخه runtime از process.version و برای مسیر از process.cwd کمک بگیر.", "برای هر مقدار برچسب روشن بنویس و فایل را با node اجرا کن."],
        difficulty: "easy",
      },
      {
        title: "اسکریپت‌های پروژه تیمی",
        description: "package.jsonای برای سرویس Node بساز که start، test و یک نسخه runtime مشخص داشته باشد؛ dependency غیرضروری اضافه نکن.",
        starterCode: `{
  "name": "study-api",
  "private": true,
  "type": "module",
  "scripts": {},
  "engines": {}
}`,
        expectedHint: "اسکریپت‌ها دستورهای قابل‌تکرار و engines نسخه runtime را مستند کنند.",
        steps: ["نام‌های start و test را زیر scripts اضافه کن و فرمان‌های واقعی پروژه را مشخص کن.", "نسخه Node را در engines بنویس و JSON را با parser یا npm بررسی کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Node.js محیط اجرای JavaScript در سمت سرور است و npm وابستگی‌ها و فرمان‌های پروژه را مدیریت می‌کند. API محیط را بشناس و نسخه‌ها را با lockfile تکرارپذیر کن.",
    nextLessonHint: "در درس بعد ماژول‌های ES را می‌آموزیم تا کد سرور را به فایل‌های کوچک و مرزبندی‌شده تقسیم کنی.",
    stuckHints: ["اگر API شناخته نمی‌شود، بررسی کن کد برای Node نوشته شده یا مرورگر.", "اگر npm run script خطا دارد، نام script، مسیر فایل و نسخه Node را ببین."],
    relatedLessonSlug: "promises-and-async-await",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "nodejs-es-modules",
    title: "ماژول‌های ES و سازمان‌دهی فایل‌ها",
    durationMinutes: 18,
    whyItMatters: "فایل تک‌تکه با رشد پروژه سخت جست‌وجو و آزمایش می‌شود. ماژول‌ها مسئولیت را جدا می‌کنند و روشن می‌سازند هر فایل چه چیزی ارائه می‌دهد و چه وابستگی‌ای مصرف می‌کند.",
    prerequisites: "با package.json و توابع JavaScript آشنا باش.",
    content: `در ماژول ES، \`export\` مقداری را از فایل در دسترس دیگر فایل‌ها می‌گذارد و \`import\` آن را مصرف می‌کند. named export می‌تواند چند مقدار داشته باشد؛ default export برای خروجی پیش‌فرض فایل است. نوع export/import باید با هم سازگار باشد.

Node برای تفسیر فایل‌ها از تنظیم پروژه و پسوند استفاده می‌کند. با \`\"type\": \"module\"\` در package.json می‌توان فایل‌های \`.js\` را به‌عنوان ES module تفسیر کرد؛ پسوند \`.mjs\` هم برای ماژول صریح است. مسیر نسبی در Node ESM باید دقیق و معمولاً همراه پسوند فایل باشد.

فایل را به‌گونه‌ای تقسیم کن که هر ماژول یک مسئولیت روشن داشته باشد. از حلقه وابستگی بی‌دلیل دوری کن؛ اگر دو فایل پیوسته یکدیگر را import می‌کنند، شاید مرز مسئولیت درست انتخاب نشده است. exportهای عمومی را محدود نگه دار تا تغییر داخلی، مصرف‌کننده‌های زیادی را نشکند.

در CommonJS از \`require\` و \`module.exports\` استفاده می‌شود. دو نظام ماژول قراردادهای متفاوتی دارند؛ ترکیب آن‌ها در پروژه بدون شناخت تنظیم runtime می‌تواند خطای import بسازد. از همان قالبی استفاده کن که package و ابزار پروژه تعیین کرده‌اند.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — export نام‌دار",
      explanation: "ماژول تابع را با نام مشخص export می‌کند و ماژول دیگر همان نام را وارد می‌کند.",
      code: `// src/math.js
export function sum(a, b) {
  return a + b;
}

// src/app.js
import { sum } from "./math.js";
// خروجی تابع واردشده را مصرف می‌کنیم
console.log(sum(4, 6));`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — default و named export",
      explanation: "یک فایل می‌تواند خروجی پیش‌فرض و خروجی نام‌دار داشته باشد؛ import هرکدام syntax متفاوت دارد.",
      code: `// src/format.js
export const prefix = "درس";
export default function formatTitle(title) {
  return prefix + ": " + title;
}

// در فایل مصرف‌کننده:
// import formatTitle, { prefix } from "./format.js";`,
    },
    mistakes: [
      { mistake: "در Node ESM مسیر import نسبی را ناقص می‌نویسند.", why: "Node ممکن است پسوند را مثل برخی bundlerهای فرانت‌اند حدس نزند.", fix: "نام فایل و پسوند را در مسیر نسبی دقیق بنویس و تنظیم type/module را بررسی کن." },
      { mistake: "named export را مثل default import می‌کنند.", why: "ساختار export و import با هم جفت نیست و مقدار موردانتظار پیدا نمی‌شود.", fix: "نام را داخل آکولاد import کن یا export default متناظر تعریف کن." },
      { mistake: "CommonJS و ES module را بی‌توجه ترکیب می‌کنند.", why: "Runtime ممکن است syntax یا رفتار load متفاوتی انتظار داشته باشد.", fix: "type در package.json، پسوند فایل و تنظیم runtime را مشخص و یک الگوی پروژه را دنبال کن." },
    ],
    keyPoints: ["export و import مرز دسترسی بین فایل‌های ES module هستند.", "default و named export شکل‌های import متفاوت دارند.", "Node ESM به تنظیم پروژه و مسیر/پسوند دقیق وابسته است.", "CommonJS و ESM دو قرارداد متفاوت‌اند؛ بی‌دلیل ترکیبشان نکن."],
    exercises: [
      {
        title: "ماژول محاسبه مدت",
        description: "تابع estimateDuration را در یک ماژول named export و در ماژولی دیگر import و استفاده کن.",
        starterCode: `// src/duration.js
export function estimateDuration(minutesPerLesson, lessonCount) {
  // حاصل‌ضرب را برگردان
}

// src/app.js
// تابع را از فایل duration وارد کن`,
        expectedHint: "تابع از فایل جدا وارد شود و مجموع دقیقه را برای ورودی مشخص برگرداند.",
        steps: ["تابع را با export نام‌دار تعریف و نوع/نام پارامترها را روشن کن.", "در app مسیر نسبی همراه پسوند را import کن و با مقدار نمونه تابع را فراخوانی کن."],
        difficulty: "easy",
      },
      {
        title: "طراحی API عمومی ماژول دامنه",
        description: "یک ماژول course-utils بساز که تابع‌های normalizeTitle و totalMinutes را صادر کند؛ فایل مصرف‌کننده فقط API لازم را import کند و به جزئیات داخلی وابسته نباشد.",
        starterCode: `// src/course-utils.js
// API عمومی ماژول را تعریف کن

// src/app.js
// فقط exportهای لازم را import کن`,
        expectedHint: "دو export نام‌دار مشخص باشند و مصرف‌کننده تابع‌ها را از یک مسیر واحد وارد کند.",
        steps: ["توابع کوچک را در فایل دامنه تعریف کن و exportهای موردنیاز را انتخاب کن.", "در فایل برنامه مسیر و نام‌های import را دقیق تطبیق بده و از export داخلی غیرضروری پرهیز کن."],
        difficulty: "challenge",
      },
    ],
    summary: "ES module کد را با export/import میان فایل‌ها تقسیم می‌کند. تنظیم type/module و مسیرهای دقیق Node را رعایت کن و API عمومی کوچک نگه دار.",
    nextLessonHint: "در درس بعد فایل‌ها را با fs/promises و path می‌خوانیم و می‌نویسیم، بدون مسدودکردن جریان ناهمگام.",
    stuckHints: ["اگر import پیدا نمی‌شود، type در package.json و پسوند فایل مقصد را بررسی کن.", "اگر مقدار import undefined است، شکل named/default export را با import تطبیق بده."],
    relatedLessonSlug: "nodejs-runtime-and-npm",
  },
  {
    slug: "nodejs-filesystem-paths",
    title: "فایل‌سیستم، مسیرها و داده محلی",
    durationMinutes: 21,
    whyItMatters: "ابزارهای سرور و خط فرمان گاهی فایل تنظیمات یا داده می‌خوانند و گزارش می‌نویسند. API ناهمگام فایل و ساخت مسیر امن، از مسدودکردن سرور و خطاهای وابسته به پوشه اجرای کاربر جلوگیری می‌کند.",
    prerequisites: "ES module، Promise، async/await و object را بلد باش.",
    content: `ماژول‌های داخلی Node با پیشوند \`node:\` از وابستگی ثالث تفکیک می‌شوند. \`node:fs/promises\` نسخه Promiseمحور عملیات فایل را می‌دهد و \`node:path\` ابزار ساخت مسیر متناسب با سیستم‌عامل است.

\`readFile\` محتوا را به‌صورت Buffer می‌خواند مگر encoding مثل utf8 بدهی. \`writeFile\` فایل را می‌نویسد؛ گزینه‌هایی مانند flag یا mode باید آگاهانه انتخاب شوند. عملیات فایل asynchronous است و باید خطای نبودن فایل، دسترسی یا مسیر نامعتبر را مدیریت کنی.

مسیر نسبی به پوشه کاری فرایند وابسته است، نه الزاماً پوشه فایل فعلی. برای فایل کنار ماژول، مسیر را از URL ماژول بساز یا با path.resolve ریشه قابل‌اعتماد تعیین کن. ورودی کاربر را بدون کنترل به مسیر فایل نچسبان؛ مسیر traversal می‌تواند بیرون پوشه مجاز را هدف بگیرد.

برای داده‌های کوچک آموزشی JSON می‌تواند مناسب باشد، اما نوشتن هم‌زمان چند درخواست روی همان فایل نیازمند هماهنگی است. برای داده پرتغییر یا چند کاربر، دیتابیس مناسب‌تر است. همیشه encoding و خطا را صریح مدیریت کن.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — خواندن فایل متنی",
      explanation: "readFile به‌صورت Promise استفاده می‌شود؛ encoding رشته برمی‌گرداند و خطا در catch مدیریت می‌شود.",
      code: `import { readFile } from "node:fs/promises";

async function readNotes() {
  try {
    // encoding خروجی را به رشته UTF-8 تبدیل می‌کند
    const text = await readFile("notes.txt", "utf8");
    console.log(text);
  } catch (error) {
    console.error("خواندن یادداشت ناموفق بود", error);
  }
}

readNotes();`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — ساخت مسیر مستقل از جداکننده سیستم‌عامل",
      explanation: "path.join مسیر را با جداکننده مناسب می‌سازد و فایل را در پوشه data قرار می‌دهد.",
      code: `import path from "node:path";
import { writeFile } from "node:fs/promises";

const dataPath = path.join(process.cwd(), "data", "summary.txt");
// فایل UTF-8 در مسیر ساخته‌شده نوشته می‌شود
await writeFile(dataPath, "گزارش هفتگی", "utf8");`,
    },
    mistakes: [
      { mistake: "از fs همگام برای درخواست پرتکرار سرور استفاده می‌کنند.", why: "خواندن/نوشتن همگام event loop را تا پایان I/O متوقف می‌کند.", fix: "در مسیرهای سرور از APIهای fs/promises یا callback ناهمگام استفاده کن." },
      { mistake: "مسیر نسبی را همیشه نسبت به فایل کد فرض می‌کنند.", why: "مسیر نسبی معمولاً بر اساس process.cwd() حل می‌شود و فرمان می‌تواند از پوشه دیگری اجرا شود.", fix: "ریشه را آگاهانه مشخص کن و از node:path یا URL ماژول برای ساخت مسیر استفاده کن." },
      { mistake: "مسیر دریافتی از کاربر را مستقیم می‌خوانند.", why: "ورودی مثل ../ می‌تواند دسترسی را از پوشه موردنظر بیرون ببرد.", fix: "ورودی را به شناسه/نام مجاز محدود و مسیر resolved را درون پوشه مجاز نگه دار." },
    ],
    keyPoints: ["fs/promises عملیات فایل را به‌صورت Promise فراهم می‌کند.", "encoding utf8 خروجی متن می‌دهد؛ بدون آن readFile معمولاً Buffer برمی‌گرداند.", "مسیر نسبی به پوشه کاری فرایند وابسته است.", "مسیر ورودی را اعتبارسنجی کن و برای داده پرتغییر از فایل ساده فراتر برو."],
    exercises: [
      {
        title: "خواندن تنظیمات JSON",
        description: "تابع async بساز که settings.json را با utf8 بخواند، JSON.parse کند و خطای فایل یا JSON نامعتبر را به پیام روشن تبدیل کند.",
        starterCode: `import { readFile } from "node:fs/promises";

async function readSettings() {
  // فایل را بخوان و JSON را parse کن
}`,
        expectedHint: "خطای خواندن و خطای parse مدیریت شوند و تابع Promise نتیجه مشخص داشته باشد.",
        steps: ["readFile را با encoding utf8 و await صدا بزن.", "JSON.parse را در try/catch قرار بده و برای خطای فایل/ساختار پیام قابل‌تشخیص ثبت کن."],
        difficulty: "easy",
      },
      {
        title: "نوشتن گزارش در مسیر امن",
        description: "گزارش دوره را در پوشه data بنویس؛ نام فایل از یک فهرست مجاز انتخاب شود، پوشه در صورت نیاز ساخته و خطای دسترسی مدیریت شود.",
        starterCode: `import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

async function saveReport(fileName, text) {
  // نام، مسیر و نوشتن را کنترل کن
}`,
        expectedHint: "مسیر فقط در پوشه data ساخته شود و نام فایل از مقدار دلخواه مسیر عبور نکند.",
        steps: ["نام فایل را با فهرست یا regex محدود کن و هیچ جداکننده مسیر را نپذیر.", "پوشه data را با recursive بساز، مسیر را با path.join تشکیل و خطای writeFile را مدیریت کن."],
        difficulty: "challenge",
      },
    ],
    summary: "fs/promises فایل را ناهمگام می‌خواند/می‌نویسد و path مسیر را متناسب با سیستم می‌سازد. ورودی مسیر و خطای I/O را جدی بگیر؛ فایل ساده جای دیتابیس پرترافیک نیست.",
    nextLessonHint: "در درس بعد HTTP server و چرخه درخواست/پاسخ را با ماژول داخلی http می‌سازیم.",
    stuckHints: ["اگر فایل پیدا نمی‌شود، process.cwd و مسیر resolve‌شده را چاپ کن.", "اگر JSON parse خطا دارد، محتوا را به‌عنوان رشته بررسی کن؛ خطای I/O با خطای parse فرق دارد."],
    relatedLessonSlug: "nodejs-es-modules",
  },
  {
    slug: "nodejs-http-server",
    title: "سرور HTTP و چرخه درخواست/پاسخ",
    durationMinutes: 22,
    whyItMatters: "مرورگر برای دریافت داده با سرور HTTP صحبت می‌کند. فهم درخواست، مسیر، متد و پاسخ پایه ساخت API است و کمک می‌کند وضعیت موفقیت یا خطا را به‌جای متن مبهم به کلاینت اعلام کنی.",
    prerequisites: "Node runtime، ماژول‌های داخلی و async/await را بلد باش.",
    content: `HTTP پروتکلی درخواست/پاسخی است. درخواست معمولاً متد، مسیر، header و گاهی body دارد؛ پاسخ status code، header و body دارد. سرور باید برای هر درخواست پاسخ بدهد و نوع محتوا را درست اعلام کند.

ماژول داخلی \`node:http\` با \`createServer()\` سرور ساده می‌سازد. callback درخواست و پاسخ را می‌گیرد. برای body باید داده‌های stream را مدیریت کرد؛ در درخواست‌های کوچک می‌توان تکه‌ها را جمع کرد، ولی باید حداکثر اندازه و خطا را کنترل کرد.

Route را با متد و pathname تطبیق بده، نه با تطبیق مبهم رشته. پاسخ JSON را با \`Content-Type: application/json\` بفرست. وضعیت 200 برای موفقیت، 201 برای ساخت، 400 برای ورودی نامعتبر و 404 برای مسیر ناشناخته نمونه‌های رایج‌اند.

نمونه‌های این درس برای نمایش معماری‌اند و سرور در Lab اجرا نمی‌شود. سرور واقعی باید روی پورت تنظیم‌شده گوش دهد، error event را مدیریت کند و پشت reverse proxy/TLS و پیکربندی محیط اجرا شود.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — دو route پاسخ‌گو",
      explanation: "pathname مسیر را بدون query می‌دهد؛ هر شاخه status و نوع محتوا را مشخص می‌کند.",
      code: `import { createServer } from "node:http";

const server = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    // پاسخ ساده برای وضعیت سرویس
    response.end("سرویس فعال است");
    return;
  }
  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  response.end("مسیر پیدا نشد");
});`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — پاسخ JSON با status",
      explanation: "JSON.stringify پاسخ object را به متن تبدیل می‌کند و Content-Type به کلاینت شکل داده را اعلام می‌کند.",
      code: `import { createServer } from "node:http";

const server = createServer((request, response) => {
  const body = JSON.stringify({ ok: true, service: "study-api" });
  // header و status باید پیش از end تنظیم شوند
  response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  response.end(body);
});`,
    },
    mistakes: [
      { mistake: "پاسخ را بدون Content-Type می‌فرستند.", why: "کلاینت ممکن است body را به شکل نادرست تفسیر کند.", fix: "برای JSON نوع application/json و برای متن نوع متن مناسب را در header قرار بده." },
      { mistake: "در همه مسیرها status 200 می‌دهند.", why: "کلاینت نمی‌تواند نبود مسیر یا خطای ورودی را درست تشخیص دهد.", fix: "status code را براساس نتیجه درخواست انتخاب کن و body را با آن هماهنگ نگه دار." },
      { mistake: "URL خام را با رشته‌های تصادفی مقایسه می‌کنند.", why: "query string و encoding باعث تطبیق اشتباه route می‌شود.", fix: "از URL parser با base مناسب برای خواندن pathname و searchParams استفاده کن." },
    ],
    keyPoints: ["HTTP درخواست و پاسخ را با method، path، header، body و status می‌سازد.", "هر route باید پاسخ واضح و نوع محتوا داشته باشد.", "pathname را از URL parse کن و status مناسب را برگردان.", "سرور واقعی نیازمند مدیریت خطا، پیکربندی و محدودیت درخواست است."],
    exercises: [
      {
        title: "افزودن route سلام",
        description: "به سرور ساده routeای اضافه کن که برای GET /greeting پاسخ JSON شامل پیام فارسی بدهد و مسیرهای دیگر 404 شوند.",
        starterCode: `import { createServer } from "node:http";

const server = createServer((request, response) => {
  // method و مسیر را بررسی کن
});`,
        expectedHint: "GET /greeting status 200 و JSON برگرداند؛ درخواست‌های دیگر 404 باشند.",
        steps: ["متد و pathname را جدا و دقیق بررسی کن.", "برای route درست Content-Type JSON و status مناسب بگذار؛ برای بقیه پاسخ 404 ارسال کن."],
        difficulty: "easy",
      },
      {
        title: "پاسخ API با مسیر و query",
        description: "routeای برای GET /api/lessons?limit=N بساز که عدد limit را اعتبارسنجی کند، فهرست را برش دهد و برای مقدار نامعتبر 400 برگرداند.",
        starterCode: `import { createServer } from "node:http";

const lessons = [{ id: 1, title: "HTML" }, { id: 2, title: "CSS" }];

const server = createServer((request, response) => {
  // URL و limit را parse و اعتبارسنجی کن
});`,
        expectedHint: "query از URL parser خوانده شود؛ ورودی نامعتبر 400 و ورودی معتبر JSON با limit بازگرداند.",
        steps: ["request.url را با base ثابت به URL تبدیل و pathname را با method تطبیق بده.", "limit را به عدد محدود تبدیل کن، NaN/حد منفی را رد کن و فقط در حالت معتبر JSON پاسخ بده."],
        difficulty: "challenge",
      },
    ],
    summary: "Node HTTP سرور درخواست را route و پاسخ را با status، header و body برمی‌گرداند. مسیر و ورودی را دقیق parse و statusهای خطا را مانند موفقیت جدی بگیر.",
    nextLessonHint: "در درس بعد endpointهای REST را طراحی می‌کنیم و اعتبارسنجی و خطاهای ورودی را از پاسخ موفق جدا می‌سازیم.",
    stuckHints: ["اگر پاسخ اشتباه است، URL خام، pathname، method و status را جدا چاپ کن.", "اگر کلاینت JSON نمی‌خواند، Content-Type و JSON.stringify را پیش از response.end بررسی کن."],
    relatedLessonSlug: "nodejs-filesystem-paths",
  },
  {
    slug: "nodejs-rest-api-validation",
    title: "REST API، اعتبارسنجی و خطاها",
    durationMinutes: 22,
    whyItMatters: "API قرارداد داده بین کلاینت و سرور است. متدهای روشن، status درست و اعتبارسنجی ورودی باعث می‌شوند کلاینت رفتار قابل‌پیش‌بینی داشته باشد و داده نامعتبر به منطق دامنه راه پیدا نکند.",
    prerequisites: "HTTP request/response و object/array را بشناس.",
    content: `REST الگوی طراحی resourceمحور است، نه کتابخانه یا قانون تک‌نسخه‌ای. URL معمولاً منبع را نام می‌برد و HTTP method نوع عملیات را مشخص می‌کند؛ GET خواندن، POST ساخت، PUT/PATCH تغییر و DELETE حذف را بیان می‌کند.

برای endpoint مانند \`/api/lessons\` مسیر و متد را با هم بررسی کن. \`POST\` باید body را parse کند و ورودی را اعتبارسنجی کند: نوع title، طول مناسب و فیلدهای لازم. ورودی نامعتبر پاسخ 400 می‌گیرد؛ موفقیت ساخت منبع معمولاً 201 است.

Body درخواست از stream می‌آید و می‌تواند بزرگ یا خراب باشد. حد اندازه بگذار، JSON.parse را داخل try/catch انجام بده و خطای parse را به پاسخ 400 تبدیل کن. به کلاینت جزئیات stack trace نده؛ آن را در log سرور ثبت کن و پاسخ عمومی برگردان.

مثال آموزشی در این درس از حافظه استفاده می‌کند و داده پس از restart از بین می‌رود. API production به storage پایدار، احراز هویت/مجوز متناسب با منبع، rate limiting و logging نیاز دارد. Runner برای این API فعال نیست.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — اعتبارسنجی داده تازه",
      explanation: "مقدارهای غیررشته‌ای و عنوان خالی پیش از ساخت resource رد می‌شوند.",
      code: `function validateLesson(input) {
  if (typeof input !== "object" || input === null) return null;
  const title = input.title;
  // ورودی ناشناخته را پیش از استفاده محدود می‌کنیم
  if (typeof title !== "string" || title.trim() === "") return null;
  return { title: title.trim() };
}`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — پاسخ خطای HTTP عمومی",
      explanation: "جزئیات داخلی در سرور ثبت می‌شود اما پاسخ کلاینت پیام کنترل‌شده و status مشخص دارد.",
      code: `function sendServerError(response, error) {
  // جزئیات برای log داخلی است، نه پاسخ عمومی
  console.error("درخواست ناموفق شد", error);
  response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify({ error: "خطای داخلی سرور" }));
}`,
    },
    mistakes: [
      { mistake: "بدنه JSON را بدون catch parse می‌کنند.", why: "JSON ناقص باعث exception می‌شود و handler درخواست ممکن است بی‌پاسخ بماند.", fix: "JSON.parse و خواندن body را کنترل و برای payload نامعتبر پاسخ 400 بده." },
      { mistake: "هر خطا را 200 یا 500 برمی‌گردانند.", why: "ورودی بد و خطای داخلی معنای متفاوت دارند و کلاینت نمی‌تواند علت را بفهمد.", fix: "خطای اعتبارسنجی را 400، منبع ناموجود را 404 و خطای غیرمنتظره را 500 کن." },
      { mistake: "Stack trace یا پیام دیتابیس را به کلاینت می‌فرستند.", why: "جزئیات داخلی می‌تواند مسیر فایل، query یا اطلاعات حساس افشا کند.", fix: "جزئیات را در log کنترل‌شده نگه دار و پاسخ عمومی و غیرحساس بده." },
    ],
    keyPoints: ["REST resource را با مسیر و متد HTTP توصیف می‌کند.", "Body را محدود، parse و پیش از ورود به منطق دامنه validate کن.", "Statusهای HTTP باید تفاوت موفقیت، ورودی بد و خطای داخلی را نشان دهند.", "پاسخ عمومی را از log داخلی و اطلاعات حساس جدا نگه دار."],
    exercises: [
      {
        title: "اعتبارسنجی ورودی درس",
        description: "تابعی بنویس که unknown بگیرد، object بودن، title رشته و طول غیرخالی را بررسی و نسخه trimشده را برگرداند.",
        starterCode: `function parseLesson(input) {
  // ورودی را بررسی و null یا درس معتبر برگردان
}`,
        expectedHint: "عنوان خالی، عددی یا object تهی رد شود؛ عنوان معتبر trim شود.",
        steps: ["ابتدا null و نوع object را بررسی کن تا دسترسی امن باشد.", "نوع title و trim‌شده نبودنش را بسنج و فقط پس از عبور، object معتبر تازه برگردان."],
        difficulty: "easy",
      },
      {
        title: "endpoint ایجاد درس با محدودیت body",
        description: "برای POST /api/lessons body را با محدودیت اندازه بخوان، JSON را parse و validate کن؛ پاسخ 201 برای درس معتبر و 400 برای ورودی خراب بده.",
        starterCode: `// قرارداد endpoint را مشخص کن
// متد و مسیر، خواندن body، parse، اعتبارسنجی و پاسخ status`,
        expectedHint: "هر مسیر خطا پاسخ داشته باشد و ورودی نامعتبر به storage نرسد.",
        steps: ["متد و pathname را در ابتدای handler بررسی کن و body را با سقف اندازه بخوان.", "JSON.parse و validate را کنترل کن؛ خطای ورودی را 400، موفقیت را 201 و جزئیات داخلی را فقط در log نگه دار."],
        difficulty: "challenge",
      },
    ],
    summary: "API قرارداد resourceها را با route، method، status و JSON بیان می‌کند. اعتبارسنجی مرزی و پاسخ خطای کنترل‌شده، داده و اطلاعات داخلی را محافظت می‌کنند.",
    nextLessonHint: "در درس پایانی خطا، متغیر محیطی، تست و مرز امنیتی را در پروژه API نهایی کنار هم قرار می‌دهیم.",
    stuckHints: ["ورودی را unknown فرض کن تا پیش از بررسی نتوانی بی‌دلیل فیلد بخوانی.", "اگر درخواست می‌ماند، همه branchها را بررسی کن که response.end یا پاسخ مناسب دارند."],
    relatedLessonSlug: "nodejs-http-server",
  },
  {
    slug: "nodejs-security-testing-project",
    title: "تنظیمات، امنیت، تست و پروژه پایانی",
    durationMinutes: 24,
    whyItMatters: "سرویس قابل‌اعتماد فقط پاسخ درست نمی‌دهد؛ تنظیمات محیطی، مدیریت خطا، آزمون و مرز امنیتی هم دارد. تمرین این عادت‌ها از نشت راز و regression جلوگیری می‌کند و API را برای تغییر آینده آماده می‌سازد.",
    prerequisites: "ماژول‌ها، فایل، HTTP و اعتبارسنجی را از درس‌های قبل مرور کن.",
    content: `تنظیمات وابسته به محیط مثل port و connection string را در متغیر محیطی قرار بده؛ مقدار secret را در سورس یا Git ثبت نکن. در محیط محلی می‌توان از فایل env غیرنسخه‌بندی‌شده استفاده کرد و \`.env.example\` نام متغیرهای لازم را بدون مقدار حساس مستند می‌کند.

اعتبارسنجی و authorization دو مفهوم جدا هستند. اعتبارسنجی می‌گوید ورودی شکل مجاز دارد؛ authorization می‌گوید کاربر فعلی اجازه انجام این عمل روی این منبع را دارد. پنهان‌کردن دکمه در UI جای بررسی سمت سرور را نمی‌گیرد.

\`node:test\` و \`node:assert/strict\` ماژول‌های داخلی ساده برای تست‌اند. تابع خالص و کوچک راحت‌تر آزمایش می‌شود. برای endpointها علاوه بر حالت موفق، ورودی نامعتبر، منبع ناموجود و خطای وابستگی را هم تست کن.

پروژه پایانی «API فهرست مطالعه» است: GET فهرست، POST درس با اعتبارسنجی و DELETE بر اساس شناسه در حافظه. برای نسخه production، دیتابیس، احراز هویت، CORS/TLS و rate limit باید جدا طراحی شوند؛ مثال‌ها در آزمایشگاه اجرا نمی‌شوند.`,
    codeExample: {
      language: "javascript",
      caption: "مثال ساده — خواندن port از محیط",
      explanation: "port ورودی رشته‌ای است؛ پیش از listen باید به عدد معتبر تبدیل و محدوده‌اش بررسی شود.",
      code: `const rawPort = process.env.PORT ?? "3000";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT باید عدد معتبر باشد");
}
// مقدار معتبر را به سرور بسپار
console.log("port:", port);`,
    },
    secondCodeExample: {
      language: "javascript",
      caption: "مثال دوم — تست تابع اعتبارسنجی",
      explanation: "node:test تابع خالص را با ورودی معتبر و نامعتبر می‌سنجد و assert نتیجه موردانتظار را بررسی می‌کند.",
      code: `import test from "node:test";
import assert from "node:assert/strict";

function normalizeTitle(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

test("عنوان معتبر trim می‌شود", () => {
  // رفتار مثبت و منفی تابع را می‌سنجیم
  assert.equal(normalizeTitle("  HTML  "), "HTML");
  assert.equal(normalizeTitle("   "), null);
});`,
    },
    mistakes: [
      { mistake: "PORT و secret را مستقیم در کد ثابت می‌کنند.", why: "تنظیمات محیط‌ها متفاوت است و secret ممکن است به مخزن برسد.", fix: "از environment استفاده کن، مقدار را validate و فایل محلی را ignore کن." },
      { mistake: "معتبر بودن ورودی را با مجاز بودن کاربر یکی می‌دانند.", why: "داده می‌تواند درست شکل گرفته باشد اما کاربر اجازه دسترسی به آن را نداشته باشد.", fix: "در سرور هم schema ورودی و هم مجوز کاربر برای منبع را جدا بررسی کن." },
      { mistake: "فقط مسیر موفق را تست می‌کنند.", why: "مرز ورودی و branchهای خطا بیشترین احتمال شکست و افشای اطلاعات را دارند.", fix: "تست معتبر، خالی، ناموجود، داده خراب و خطای وابستگی را اضافه کن." },
    ],
    keyPoints: ["تنظیمات محیطی را خارج از سورس نگه دار و ورودی را validate کن.", "اعتبارسنجی شکل داده با authorization کاربر فرق دارد.", "تست تابع خالص و مسیرهای خطا regression را زود آشکار می‌کند.", "پروژه نهایی API حافظه‌ای است؛ برای production به storage و امنیت بیشتر نیاز دارد."],
    exercises: [
      {
        title: "اعتبارسنجی متغیر PORT",
        description: "تابعی بساز که مقدار محیطی PORT را به عدد صحیح در بازه ۱ تا ۶۵۵۳۵ تبدیل کند و برای مقدار نامعتبر خطای مشخص بدهد.",
        starterCode: `function parsePort(value) {
  // تبدیل، محدوده و پیام خطا را پیاده کن
}`,
        expectedHint: "رشته عددی معتبر پذیرفته و رشته خالی، اعشاری و عدد خارج از بازه رد شود.",
        steps: ["تبدیل Number را انجام بده و NaN/عدد غیرصحیح را بررسی کن.", "محدوده پورت را کنترل و برای خطای هر ورودی پیام مشخص برگردان یا exception مستند بده."],
        difficulty: "easy",
      },
      {
        title: "پروژه نهایی: API فهرست مطالعه",
        description: "یک سرور ماژولار بساز که GET فهرست، POST با اعتبارسنجی و DELETE با شناسه داشته باشد؛ خطاها status درست، تنظیمات از محیط و منطق اعتبارسنجی دارای تست باشند.",
        starterCode: `// server.js: routeها و پاسخ HTTP
// lessons.js: منطق فهرست و اعتبارسنجی
// lessons.test.js: آزمون رفتارهای معتبر و نامعتبر`,
        expectedHint: "منطق دامنه از HTTP جدا باشد؛ ورودی نامعتبر ذخیره نشود و همه routeها پاسخ status/body روشن داشته باشند.",
        steps: ["ابتدا مدل داده و توابع خالص add/remove/validate را تعریف و جداگانه تست کن.", "سپس routeها را به منطق دامنه وصل کن، port را از محیط بخوان و مسیرهای موفق/خطا/مجوز را بررسی کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Node.js سرویس را با تنظیم محیطی، اعتبارسنجی، مجوز، تست و خطای کنترل‌شده قابل‌اعتمادتر می‌کند. پروژه نهایی این عادت‌ها را در API کوچک فهرست مطالعه جمع می‌کند.",
    nextLessonHint: "پس از Node.js، Python مسیر مستقل مناسبی برای اسکریپت، تحلیل داده و برنامه‌نویسی عمومی است.",
    stuckHints: ["اگر port نامعتبر است، مقدار خام environment را قبل از Number چاپ و محدوده را بررسی کن.", "اگر تست سخت است، ابتدا منطق خالص را از request/response جدا کن."],
    relatedLessonSlug: "nodejs-rest-api-validation",
  },
]);
