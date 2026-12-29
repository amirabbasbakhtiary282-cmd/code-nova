// Curated teaching knowledge base for Nova AI's internal engine.
//
// This is deliberately a SMALL, hand-verified corpus — not a model. The
// internal engine answers from here plus the live lesson context the caller
// supplies, so every answer is traceable and never hallucinated. New entries
// are plain data; the engines below stay pure functions over this + context.
//
// All prose is Persian (the product's primary language). English callers get a
// best-effort localized wrapper in the engine layer.

export interface ConceptEntry {
  /** Canonical topic id, also used for keyword matching. */
  id: string;
  /** Aliases that should match this concept (lowercased, Persian/English). */
  aliases: string[];
  title: string;
  summary: string;
  example?: { language: string; code: string };
  commonMistakes: string[];
}

export const CONCEPTS: ConceptEntry[] = [
  {
    id: "variable",
    aliases: ["متغیر", "variable", "انتصاب", "assignment"],
    title: "متغیرها و انتصاب",
    summary:
      "متغیر نامی است که به یک مقدار اشاره می‌کند. در جاوا‌اسکریپت با let (تغییرپذیر)، const (غیرقابل تغییر) و var (تابع‌محور) تعریف می‌شود. مقداردهی را «انتصاب» می‌گویند.",
    example: { language: "javascript", code: "let count = 0;\ncount = count + 1;\nconst name = 'کدنوا';" },
    commonMistakes: [
      "استفاده از const برای مقداری که بعداً تغییر می‌کند → خطای reassignment.",
      "فراموش کردن انتصاب قبل از استفاده → ReferenceError.",
    ],
  },
  {
    id: "function",
    aliases: ["تابع", "function", "function declaration", "arrow function"],
    title: "توابع",
    summary:
      "تابع بلوکی از کد قابل‌استفادهٔ مجدد است که ورودی (پارامتر) می‌گیرد و خروجی برمی‌گرداند. در جاوا‌اسکریپت هم تابع معمولی (function) و هم تابع فاقد‌نام (arrow =>) داریم. تابع باید صراحتاً return داشته باشد تا مقدار بدهد.",
    example: { language: "javascript", code: "function add(a, b) {\n  return a + b;\n}\nconst multiply = (a, b) => a * b;" },
    commonMistakes: [
      "فراموش کردن return → تابع undefined برمی‌گرداند.",
      "اشتباه گرفتن پارامتر با متغیر بیرونی هم‌نام.",
    ],
  },
  {
    id: "loop",
    aliases: ["حلقه", "loop", "for", "while", "تکرار"],
    title: "حلقه‌ها",
    summary:
      "حلقه یک بلوک را چندبار اجرا می‌کند. for برای تکرار با شمارنده، while برای شرط، و forEach/map برای رویه‌ای روی آرایه مناسب‌اند. مراقب بی‌نهایت شدن حلقه باشید: شرط باید روزی غلط شود.",
    example: { language: "javascript", code: "for (let i = 0; i < 5; i++) {\n  console.log(i);\n}" },
    commonMistakes: [
      "شرط همیشه‌درست → حلقه بی‌نهایت.",
      "تغییر ندادن شمارنده i.",
    ],
  },
  {
    id: "array",
    aliases: ["آرایه", "array", "لیست"],
    title: "آرایه‌ها",
    summary:
      "آرایه لیست مرتبی از مقادیر است. متدهای پرکاربرد: map (تبدیل)، filter (فیلتر)، reduce (تجمیع)، find (یافتن)، forEach (پیمایش). این متدها آرایهٔ جدید برمی‌گردانند و اصل آرایه را تغییر نمی‌دهند (جز مواردی مثل push/pop/splice).",
    example: { language: "javascript", code: "const nums = [1, 2, 3];\nconst doubled = nums.map((n) => n * 2);" },
    commonMistakes: [
      "انتظار تغییر آرایه اصلی از map (آن را در متغیر جدید ذخیره کنید).",
      "استفاده از forEach به‌جای return واقعی در زنجیرهٔ متدها.",
    ],
  },
  {
    id: "async",
    aliases: ["غیرهمزمان", "async", "await", "promise", "promises"],
    title: "برنامه‌نویسی غیرهمزمان",
    summary:
      "جاوا‌اسکریپت تک‌رشته‌ای است؛ کارهای زمان‌بر (مثل درخواست شبکه) را با Promise و کلمات async/await مدیریت می‌کند. await فقط داخل تابع async کار می‌کند و اجرا را تا حل شدن وعده متوقف می‌کند.",
    example: {
      language: "javascript",
      code: "async function loadUser(id) {\n  const res = await fetch(`/api/users/${id}`);\n  if (!res.ok) throw new Error('خطا ' + res.status);\n  return res.json();\n}",
    },
    commonMistakes: [
      "فراموش کردن await → به‌جای مقدار، یک Promise می‌گیرید.",
      "ندادن catch به خطاهای شبکه.",
      "استفاده از await خارج از تابع async.",
    ],
  },
  {
    id: "dom",
    aliases: ["دوم", "dom", "document", "queryselector"],
    title: "دسترسی به DOM",
    summary:
      "DOM درخت عناصر صفحه است. با document.querySelector یا getElementById یک عنصر را پیدا می‌کنید و با textContent یا innerHTML و style محتوا/ظاهرش را تغییر می‌دهید. همیشه بررسی کنید عنصر وجود دارد.",
    example: {
      language: "javascript",
      code: "const btn = document.querySelector('#submit');\nbtn?.addEventListener('click', () => alert('ثبت شد'));",
    },
    commonMistakes: [
      "دسترسی به عنصر قبل از بارگذار شدن آن در صفحه (null).",
      "استفاده از innerHTML با ورودی کاربر → خطر XSS.",
    ],
  },
  {
    id: "sql-join",
    aliases: ["join", "پیوند", "sql join", "inner join"],
    title: "پیوند (JOIN) در SQL",
    summary:
      "JOIN دو جدول را بر اساس ستون مشترک ترکیب می‌کند. INNER JOIN فقط ردیف‌هایی را می‌آورد که در هر دو جدول تطبیق دارند؛ LEFT JOIN همهٔ ردیف‌های جدول چپ را می‌آورد و در صورت نبود تطبیق، null می‌گذارد.",
    example: {
      language: "sql",
      code: "SELECT u.name, o.id\nFROM users u\nINNER JOIN orders o ON o.user_id = u.id;",
    },
    commonMistakes: [
      "فراموش کردن شرط ON → ضرب دکارتی (Cartesian product).",
      "اشتباه گرفتن LEFT و INNER JOIN در گزارش‌گیری.",
    ],
  },
  {
    id: "python-indent",
    aliases: ["ایندنت", "indent", "تورفتگی", "python indentation"],
    title: "تورفتگی در پایتون",
    summary:
      "در پایتون تورفتگی (indentation) بخشی از نحو زبان است، نه فقط فرمت. بلوک‌های if/for/def با تورفتگی مشخص می‌شوند. اختلاط space و tab باعث خطای IndentationError می‌شود.",
    example: { language: "python", code: "def greet(name):\n    print('سلام', name)\n    if name:\n        print('خوش‌آمدید')" },
    commonMistakes: [
      "ترکیب space و tab.",
      "تورفتگی نادرست بلوک‌های تودرتو.",
    ],
  },
  {
    id: "condition",
    aliases: ["شرط", "conditional", "if", "else", "تصمیم‌گیری"],
    title: "شرط‌ها و تصمیم‌گیری",
    summary:
      "شرط با if بررسی می‌کند که یک بیان درست است یا نه و مسیر اجرا را انتخاب می‌کند. else برای مسیر مخالف و else if برای زنجیرهٔ چند گزینه‌ای است. ترکیب شرط‌های پیچیده را با متغیرهای بولین معنادار ساده کنید.",
    example: { language: "javascript", code: "if (score >= 60) {\n  console.log('قبول');\n} else {\n  console.log('نیاز به تمرین');\n}" },
    commonMistakes: ["استفاده از = (انتساب) به‌جای == / === (مقایسه) در شرط.", "شرط‌های خیلی طولانی و تودرتو به‌جای توابع کوچک با نام معنادار."],
  },
  {
    id: "object",
    aliases: ["شیء", "آبجکت", "object", "کلید مقدار", "property"],
    title: "اشیاء و کلید-مقدار",
    summary:
      "شیء مجموعه‌ای از کلید و مقدار است و داده‌های مرتبط را کنار هم نگه می‌دارد. در جاوا‌اسکریپت با نقطه (user.name) یا براکت (user['name']) به خاصیت دسترسی دارید. کلیدها معمولاً رشته‌اند.",
    example: { language: "javascript", code: "const user = { name: 'سارا', level: 2 };\nconsole.log(user.name);" },
    commonMistakes: ["خواندن خاصیتی که وجود ندارد → undefined.", "فراموش کردن کاما بین خاصیت‌ها → SyntaxError."],
  },
  {
    id: "string",
    aliases: ["رشته", "string", "متن", "حروف"],
    title: "رشته‌ها و کار با متن",
    summary:
      "رشته دنباله‌ای از نویسه‌هاست. طول آن را با length می‌گیرید و با متدهایی مثل slice، split، join، trim و replace پردازشش می‌کنید. به‌هم‌چسباندن با + یا قالب رشته‌ای `${}` انجام می‌شود.",
    example: { language: "javascript", code: "const name = '  سارا  '.trim();\nconst msg = `سلام ${name}`;" },
    commonMistakes: ["جمع عدد و رشته → الحاق ناخواسته (5 + '2' برابر '52' است).", "مقایسهٔ رشته‌ها با نادیده گرفتن فاصله‌های ابتدا/انتها."],
  },
  {
    id: "oop-class",
    aliases: ["کلاس", "class", "شی‌گرایی", "oop", "سازنده", "constructor"],
    title: "کلاس‌ها و شی‌گرایی",
    summary:
      "کلاس قالب ساخت اشیاء با حالت (خاصیت) و رفتار (متد) مشترک است. سازنده (constructor) هنگام ساخت اجرا می‌شود و this به نمونهٔ در حال ساخت اشاره می‌کند. هرجا داده و رفتارِ روی آن داده همیشه کنار هم‌اند، کلاس انتخاب خوبی است.",
    example: { language: "javascript", code: "class Car {\n  constructor(name) { this.name = name; }\n  honk() { return `${this.name} بوق زد`; }\n}" },
    commonMistakes: ["اشتباه گرفتن نمونه با خود کلاس (Car.honk به‌جای new Car().honk).", "فراموش کردن new هنگام ساخت نمونه."],
  },
  {
    id: "sql-select",
    aliases: ["select", "کوئری", "پرس‌وجو", "sql مقدماتی", "جدول"],
    title: "پرس‌وجوی SELECT در SQL",
    summary:
      "SELECT ستون‌هایی را که می‌خواهید انتخاب می‌کند، FROM جدول منبع را مشخص می‌کند و WHERE شرایط فیلتر است. ORDER BY مرتب می‌کند و LIMIT تعداد ردیف را محدود می‌کند. همیشه ستون مشخص بنویسید، نه SELECT * برای کارهای جدی.",
    example: { language: "sql", code: "SELECT name, price\nFROM products\nWHERE price > 100\nORDER BY price DESC\nLIMIT 10;" },
    commonMistakes: ["فراموش کردن WHERE در UPDATE/DELETE → تغییر همهٔ ردیف‌ها.", "استفاده از '' به‌جای کوتیشن صحیح در مقایسه‌های رشته‌ای."],
  },
  {
    id: "html-structure",
    aliases: ["html", "تگ", "semantic", "ساختار صفحه", "المان"],
    title: "ساختار HTML و تگ‌های معنایی",
    summary:
      "HTML اسکلت صفحه است و از تگ‌هایی مثل header، main، section، article و footer ساختار می‌دهد. تگ‌های معنایی (semantic) هم برای مرورگر و هم برای فناوری کمکی و موتور جست‌وجو معنای بخش را روشن می‌کنند.",
    example: { language: "html", code: "<main>\n  <article>\n    <h2>عنوان مقاله</h2>\n    <p>متن</p>\n  </article>\n</main>" },
    commonMistakes: ["استفاده از div برای همه‌چیز به‌جای تگ معنایی مناسب.", "نبستن تگ‌ها یا ترتیب نادرست تودرتویی."],
  },
  {
    id: "css-selector",
    aliases: ["css", "سلکتور", "selector", "استایل", "کلاس css"],
    title: "سلکتورها و استایل در CSS",
    summary:
      "سلکتور عنصری را که باید استایل بگیرد انتخاب می‌کند: کلاس (.)، آی‌دی (#)، تگ و ترکیب‌هایی مثل «.card h2». ویژگی (property) و مقدار (value) قانون استایل را می‌سازند و آبشار (cascade) مشخص می‌کند کدام قانون وقتی چند قانون رقیب‌اند برنده شود.",
    example: { language: "css", code: ".card h2 {\n  color: #0f766e;\n  font-weight: 700;\n}" },
    commonMistakes: ["اشتباه گرفتن کلاس و آی‌دی (.card در برابر #card).", "خاصیت‌های تکراری در یک قانون که قانون قبلی را بی‌اثر می‌کنند."],
  },
  {
    id: "git-basics",
    aliases: ["git", "گیت", "github", "commit", "کامیت", "ریپازیتوری"],
    title: "گیت و کنترل نسخه",
    summary:
      "گیت تاریخچهٔ تغییرات فایل‌ها را نگه می‌دارد. چرخهٔ پایه: git status (وضعیت)، git add (آماده‌سازی)، git commit (ثبت در تاریخچه) و git push (ارسال به مخزن راه دور). هر کامیت یک نقطهٔ بازگشت امن است.",
    example: { language: "shell", code: "git status\ngit add .\ngit commit -m \"feat: افزودن صفحهٔ تماس\"\ngit push" },
    commonMistakes: ["کامیت‌های غول‌پیکر بدون پیام معنادار.", "فراموش کردن git pull قبل از push روی مخزن مشترک."],
  },
  {
    id: "api-json",
    aliases: ["api", "json", "rest", "fetch", "جی‌سان", "وب‌اپلیکیشن"],
    title: "API و JSON",
    summary:
      "API قرارداد تبادل داده بین برنامه‌هاست. در وب رایج‌ترین شکل REST روی HTTP است و بدنهٔ پاسخ معمولاً JSON (متن ساخت‌یافته با کلید و مقدار) است. کلاینت با fetch درخواست می‌فرستد و با res.json() متن را به شیء جاوا‌اسکریپتی تبدیل می‌کند.",
    example: { language: "javascript", code: "const res = await fetch('/api/lessons');\nconst data = await res.json();" },
    commonMistakes: ["فراموش کردن بررسی res.ok قبل از مصرف پاسخ.", "تلاش برای JSON.parse روی متن HTML صفحهٔ خطا."],
  },
];

export interface ErrorPattern {
  id: string;
  /** Substring or regex source matched against the error text. */
  match: string;
  regex?: boolean;
  languages: string[];
  title: string;
  cause: string;
  fix: string;
  example?: { language: string; code: string };
}

// Ordered from most specific to most generic; first match wins.
export const ERROR_PATTERNS: ErrorPattern[] = [
  {
    id: "js-referenceerror-not-defined",
    match: "is not defined",
    languages: ["javascript", "typescript"],
    title: "ReferenceError: متغیر یا تابع تعریف‌نشده",
    cause: "به نامی اشاره کرده‌اید که هرگز تعریف نشده یا خارج از دسترس (scope) است.",
    fix: "نام را درست بنویسید، اطمینان حاصل کنید متغیر قبل از استفاده تعریف شده، و از اشتباه تایپی (case-sensitive) جلوگیری کنید.",
    example: { language: "javascript", code: "const total = price + tax; // tax باید قبلاً تعریف شود" },
  },
  {
    id: "js-typeerror-cannot-read-property",
    match: "cannot read properties of",
    languages: ["javascript", "typescript"],
    title: "TypeError: خواندن خاصیت روی undefined/null",
    cause: "روی مقداری که undefined یا null است خاصیتی را خوانده‌اید (مثلاً obj.x وقتی obj خالی است).",
    fix: "قبل از دسترسی بررسی کنید مقدار وجود دارد (if (obj) …) یا از اختصاری مثل obj?.x استفاده کنید؛ منشأ مقدار خالی را پیدا کنید.",
    example: { language: "javascript", code: "const name = user?.profile?.name ?? 'مهمان';" },
  },
  {
    id: "js-typeerror-not-a-function",
    match: "is not a function",
    languages: ["javascript", "typescript"],
    title: "TypeError: مقدار تابع نیست",
    cause: "چیزی را صدا زده‌اید که تابع نیست — احتمالاً اشتباه تایپی در نام یا گرفتن متد به‌جای خاصیت.",
    fix: "بررسی کنید نام تابع درست است و متغیر هنوز بازنویسی نشده باشد.",
  },
  {
    id: "js-syntaxerror",
    match: "SyntaxError",
    languages: ["javascript", "typescript"],
    title: "SyntaxError: خطای نحوی",
    cause: "کد از نظر گرامری اشتباه است: پرانتز/براکت بازمانده، ویرگول گم‌شده یا رشته ناتمام.",
    fix: "خط و ستون خطا را چک کنید، جفت بودن () [] {} و '' \"\" را بررسی کنید.",
  },
  {
    id: "js-json-parse",
    match: "Unexpected token",
    languages: ["javascript", "typescript"],
    title: "خطا در تجزیهٔ JSON",
    cause: "متنی که به JSON.parse می‌دهید معتبر نیست — احتمالاً رشته با '' به‌جای \" یا ویرگول اضافی.",
    fix: "مطمئن شوید ورودی واقعاً JSON است؛ تک‌کوتیشن را به دابل‌کوتیشن تبدیل کنید و از ابزار اعتبارسنج JSON استفاده کنید.",
  },
  {
    id: "py-indentation",
    match: "IndentationError",
    regex: false,
    languages: ["python"],
    title: "IndentationError در پایتون",
    cause: "تورفتگی بلوک‌ها نادرست است یا space و tab قاطی شده‌اند.",
    fix: "کل فایل را یکدست با space (معمولاً ۴ تا) تورفت کنید و tab را حذف کنید.",
  },
  {
    id: "py-nameerror",
    match: "NameError",
    languages: ["python"],
    title: "NameError در پایتون",
    cause: "متغیری را استفاده کرده‌اید که تعریف نشده است.",
    fix: "متغیر را قبل از استفاده تعریف کنید و نام را درست بنویسید (پایتون case-sensitive است).",
  },
  {
    id: "py-typeerror",
    match: "TypeError",
    languages: ["python"],
    title: "TypeError در پایتون",
    cause: "عملیات روی نوع نامناسب (مثل جمع رشته و عدد).",
    fix: "نوع‌ها را همگام کنید: str(x) یا int(x)؛ پیش از عملیات نوع را چک کنید.",
  },
  {
    id: "py-keyerror",
    match: "KeyError",
    languages: ["python"],
    title: "KeyError در پایتون",
    cause: "کلیدی را از دیکشنری خواندید که در آن نیست.",
    fix: "وجود کلید را با in بررسی کنید یا از dict.get(key, default) استفاده کنید؛ املای کلید را چک کنید.",
  },
  {
    id: "py-indexerror",
    match: "IndexError",
    languages: ["python"],
    title: "IndexError در پایتون",
    cause: "اندیسی خارج از بازهٔ لیست/رشته خواندید (مثلاً آخرین عنصرِ لیست خالی).",
    fix: "طول را با len() چک کنید و مراقب اندیس منفیِ ناخواسته در محاسبات باشید.",
  },
  {
    id: "js-rangeerror",
    match: "RangeError",
    languages: ["javascript", "typescript"],
    title: "RangeError: مقدار خارج از بازه",
    cause: "عدد یا طولی خارج از بازهٔ مجاز داده‌اید؛ در آرایه‌ها اغلب یعنی ساخت آرایه با طول بسیار بزرگ یا بازگشت بی‌نهایت.",
    fix: "ورودی را اعتبارسنجی کنید و در کدهای بازگشتی شرط پایان را بررسی کنید.",
  },
  {
    id: "sql-syntax",
    match: "syntax error",
    languages: ["sql"],
    title: "خطای نحوی SQL",
    cause: "کوئری از نظر گرامر SQL ناقص است: ویرگول اضافه/کم، کوتیشن ناتمام یا کلمهٔ کلیدی جابه‌جا.",
    fix: "کوئری را از بالا بخوانید: SELECT … FROM … WHERE … ORDER BY …؛ کوتیشن‌های رشته‌ای را ببندید.",
  },
  {
    id: "generic-unknown",
    match: "",
    languages: ["*"],
    title: "خطای عمومی",
    cause: "الگوی مشخصی شناسایی نشد.",
    fix: "پیام خطا، شمارهٔ خط و کد پیرامون آن را بررسی کنید؛ اغلب خطا در خطِ دقیقاً قبل از شمارهٔ گزارش‌شده رخ می‌دهد.",
  },
];

export interface AlgorithmEntry {
  id: string;
  aliases: string[];
  title: string;
  explanation: string;
  complexity?: string;
}

export const ALGORITHMS: AlgorithmEntry[] = [
  {
    id: "binary-search",
    aliases: ["جستجوی دودویی", "binary search"],
    title: "جستجوی دودویی",
    explanation:
      "در آرایهٔ مرتب، هربار عنصر وسط را بررسی می‌کند: اگر هدف بزرگ‌تر بود نیمهٔ چپ، وگرنه نیمهٔ راست را حذف می‌کند. هر بار نصف فضا حذف می‌شود.",
    complexity: "زمان O(log n)، فضا O(1)",
  },
  {
    id: "bubble-sort",
    aliases: ["مرتب‌سازی حبابی", "bubble sort"],
    title: "مرتب‌سازی حبابی",
    explanation:
      "با پیمایش مکرر آرایه، عناصر مجاور را جابه‌جا می‌کند تا بزرگ‌ترین‌ها به انتها بروند. ساده اما کند.",
    complexity: "زمان O(n²)، فضا O(1)",
  },
  {
    id: "quicksort",
    aliases: ["کوئیک‌سورت", "quick sort"],
    title: "کوئیک‌سورت",
    explanation:
      "یک عنصر محور (pivot) انتخاب می‌کند و آرایه را به دو بخش کوچک‌تر/بزرگ‌تر تقسیم می‌کند، سپس هر بخش را بازگشتی مرتب می‌کند.",
    complexity: "میانگین O(n log n)، بدترین O(n²)",
  },
  {
    id: "dfs",
    aliases: ["جستجوی عمقی", "depth first search", "dfs"],
    title: "جستجوی اول‌عمق (DFS)",
    explanation:
      "در گراف/درخت تا انتهای یک شاخه می‌رود و سپس بازمی‌گردد (backtrack). با پشته یا بازگشت پیاده می‌شود.",
    complexity: "زمان O(V + E)",
  },
];

/** Curated code-sample library keyed by topic id. */
export const CODE_SAMPLES: Record<string, { language: string; code: string; caption: string }> = {
  fetch: {
    language: "javascript",
    code: "async function getPosts() {\n  const res = await fetch('/api/posts');\n  if (!res.ok) throw new Error('خطا ' + res.status);\n  return res.json();\n}",
    caption: "درخواست شبکه با مدیریت خطا",
  },
  map: {
    language: "javascript",
    code: "const names = users.map((u) => u.name);",
    caption: "تبدیل آرایه با map",
  },
  filter: {
    language: "javascript",
    code: "const adults = users.filter((u) => u.age >= 18);",
    caption: "فیلتر کردن آرایه",
  },
  trycatch: {
    language: "javascript",
    code: "try {\n  riskyCall();\n} catch (err) {\n  console.error('خطا:', err.message);\n}",
    caption: "مدیریت خطا با try/catch",
  },
};
