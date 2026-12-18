import { defineLessons } from "./shared";

export const sqlLessons = defineLessons("sql", [
  {
    slug: "sql-relational-model-select",
    title: "پایگاه داده رابطه‌ای و SELECT",
    durationMinutes: 18,
    whyItMatters: "داده پایدار و مشترک را نمی‌توان همیشه در آرایه‌های حافظه نگه داشت. SQL زبان پرس‌وجو و تغییر داده در پایگاه‌های رابطه‌ای است و دانستن مدل جدول کمک می‌کند داده را ساختاریافته و قابل‌بازیابی ذخیره کنی.",
    prerequisites: "آشنایی با object و فهرست در برنامه‌نویسی کمک می‌کند؛ SQL در CodeNova Lab فعلی اجرا نمی‌شود و مثال‌ها نمایشی‌اند.",
    content: `پایگاه داده رابطه‌ای داده را در **جدول** نگه می‌دارد. ستون ویژگی و نوع داده را تعریف می‌کند؛ ردیف یک رکورد است. جدول‌ها می‌توانند با کلیدها به هم مرتبط شوند، به‌جای آنکه اطلاعات تکراری را در هر ردیف کپی کنیم.

\`SELECT\` ستون‌هایی را که می‌خواهی بخوانی مشخص می‌کند و \`FROM\` جدول منبع را. نوشتن نام ستون به‌جای ستاره بهتر است، چون قرارداد داده روشن می‌شود و تغییرهای آینده ناخواسته وارد پاسخ نمی‌شوند. نتیجه query یک جدول موقت از ردیف‌های انتخاب‌شده است.

SQL declarative است: می‌گویی چه داده‌ای لازم داری، نه دقیقاً الگوریتم پیمایش فایل. موتور پایگاه داده طرح اجرا را انتخاب می‌کند. نام ستون/جدول و مقدار داده را با هم اشتباه نگیر؛ متن literal با quote نوشته می‌شود.

در این دوره مثال‌ها با SQL استاندارد و نحو رایج SQLite نوشته شده‌اند. رفتار جزئی در PostgreSQL، MySQL و SQLite می‌تواند فرق کند؛ نوع و function اختصاصی را برای پایگاه داده پروژه بررسی کن. این درس‌ها در Lab فعلی اجرا نمی‌شوند.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — انتخاب ستون‌های مشخص",
      explanation: "query فقط عنوان و زمان را از جدول lessons می‌خواند؛ خروجی به همه ستون‌های جدول وابسته نیست.",
      code: `-- عنوان و زمان هر درس را بخوان
SELECT title, duration_minutes
FROM lessons;`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — نام مستعار ستون",
      explanation: "AS نام نمایشی ستون خروجی را خواناتر می‌کند و نام ذخیره‌شده در جدول را تغییر نمی‌دهد.",
      code: `-- نام ستون‌های نتیجه را برای گزارش روشن می‌کنیم
SELECT title AS lesson_title,
       duration_minutes AS minutes
FROM lessons;`,
    },
    mistakes: [
      { mistake: "همه‌جا SELECT * می‌نویسند.", why: "ستون‌های غیرلازم هم منتقل می‌شوند و تغییر schema قرارداد query را ناخواسته عوض می‌کند.", fix: "ستون‌های موردنیاز را نام ببر و فقط برای بررسی موقت از * استفاده کن." },
      { mistake: "نام جدول یا ستون را بدون تطبیق با schema حدس می‌زنند.", why: "شناسه ناموجود خطای query می‌دهد.", fix: "schema یا migration را ببین و نام واقعی ستون‌ها را بررسی کن." },
      { mistake: "فکر می‌کنند SELECT ردیف را به ترتیب دلخواه برمی‌گرداند.", why: "ترتیب بدون ORDER BY تضمین نمی‌شود.", fix: "اگر ترتیب مهم است، آن را در query با ORDER BY صریح تعریف کن." },
    ],
    keyPoints: ["جدول از ستون‌ها و ردیف‌ها ساخته می‌شود.", "SELECT ستون و FROM جدول منبع را مشخص می‌کند.", "نام ستون‌ها قرارداد داده‌اند؛ نام‌های مشخص از * روشن‌ترند.", "ترتیب نتیجه بدون ORDER BY تضمین‌شده نیست."],
    exercises: [
      {
        title: "فهرست دوره‌های منتشرشده",
        description: "از جدول courses فقط ستون title، level و duration_minutes را بخوان.",
        starterCode: `-- ستون‌های لازم را از جدول courses انتخاب کن`,
        expectedHint: "نام سه ستون خواسته‌شده در SELECT و courses در FROM باشد.",
        steps: ["ستون‌های موردنیاز را فهرست کن و نام دقیقشان را در SELECT بنویس.", "جدول منبع را در FROM مشخص کن و query را با ; تمام کن."],
        difficulty: "easy",
      },
      {
        title: "گزارش خلاصه کاتالوگ",
        description: "از courses عنوان را با نام مستعار course_name، سطح را با level_name و زمان را با total_minutes برگردان؛ ستون‌ها را به ترتیب موردنیاز گزارش مرتب کن.",
        starterCode: `-- نتیجه نام‌های نمایشی روشن داشته باشد
SELECT
FROM courses;`,
        expectedHint: "سه ستون با alias مشخص و ترتیب عنوان، سطح، زمان در نتیجه باشد.",
        steps: ["هر ستون را با AS و نام خروجی هدفمند نام‌گذاری کن.", "ترتیب ستون‌های SELECT را مطابق گزارش بچین و نام اصلی جدول را در FROM بنویس."],
        difficulty: "challenge",
      },
    ],
    summary: "SQL رابطه‌ای داده را در جدول‌ها نگه می‌دارد و SELECT/FROM ردیف‌ها و ستون‌های قابل‌خواندن را مشخص می‌کنند. برای قرارداد روشن، ستون‌ها را نام ببر و ترتیب را صریح درخواست کن.",
    nextLessonHint: "در درس بعد WHERE، مرتب‌سازی و محدودکردن نتیجه را یاد می‌گیری تا فقط ردیف‌های لازم را ببینی.",
    stuckHints: ["اگر ستون پیدا نمی‌شود، schema واقعی را بخوان و املای دقیق را بررسی کن.", "اگر ترتیب خروجی تغییر می‌کند، ORDER BY را اضافه کن."],
    relatedLessonSlug: "python-collections",
    relatedCourseSlug: "python",
  },
  {
    slug: "sql-where-order-limit",
    title: "فیلتر، مرتب‌سازی و محدودکردن نتیجه",
    durationMinutes: 18,
    whyItMatters: "جدول می‌تواند میلیون‌ها ردیف داشته باشد، اما گزارش معمولاً فقط یک زیرمجموعه را لازم دارد. WHERE و ORDER BY پرس‌وجو را به نیاز واقعی محدود می‌کنند و خروجی قابل‌تفسیر می‌سازند.",
    prerequisites: "ساختار SELECT و FROM را از درس پیشین بلد باش.",
    content: `\`WHERE\` ردیف‌ها را پیش از بازگرداندن براساس شرط فیلتر می‌کند. شرط می‌تواند از مقایسه، \`AND\`، \`OR\`، \`IN\` یا بازه \`BETWEEN\` تشکیل شود. از پرانتز برای روشن‌کردن اولویت AND/OR استفاده کن.

\`NULL\` به معنی مقدار نامعلوم/غایب است، نه صفر و نه رشته خالی. برای آزمودن آن باید \`IS NULL\` یا \`IS NOT NULL\` بنویسی؛ مقایسه \`= NULL\` نتیجه معمولی نمی‌دهد. شرط‌های سه‌ارزشی SQL را هنگام ترکیب null درک کن.

\`ORDER BY\` ترتیب نتیجه را صریح می‌کند. ترتیب صعودی ASC پیش‌فرض و DESC نزولی است؛ برای tie-break چند ستون بنویس. \`LIMIT\` تعداد ردیف‌های بازگشتی را محدود می‌کند و در بعضی پایگاه‌ها نحو جایگزین دارد.

برای صفحه‌بندی، مرتب‌سازی پایدار بر اساس شناسه یکتا لازم است؛ offset بزرگ می‌تواند کند شود و در داده درحال‌تغییر نتایج تکراری/جاافتاده بسازد. مقدار فیلتر را در برنامه با parameterized query بده، نه با چسباندن رشته ورودی کاربر.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — فیلتر و ترتیب نزولی",
      explanation: "WHERE فقط دوره‌های متوسط را نگه می‌دارد و ORDER BY با tie-break شناسه، ترتیب را قطعی می‌کند.",
      code: `-- دوره‌های متوسط را از طولانی به کوتاه مرتب کن
SELECT title, duration_minutes
FROM courses
WHERE level = 'intermediate'
ORDER BY duration_minutes DESC, title ASC;`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — بازه، NULL و محدودیت",
      explanation: "IS NULL نبودن مقدار را می‌سنجد؛ LIMIT فقط پنج ردیف اولِ مرتب‌شده را برمی‌گرداند.",
      code: `-- درس‌هایی با زمان مشخص در بازه ۱۰ تا ۲۰ دقیقه
SELECT title, duration_minutes
FROM lessons
WHERE duration_minutes BETWEEN 10 AND 20
  AND related_lesson_slug IS NULL
ORDER BY duration_minutes ASC, title ASC
LIMIT 5;`,
    },
    mistakes: [
      { mistake: "با = NULL نبودن مقدار را بررسی می‌کنند.", why: "NULL مقدار معلوم نیست و مقایسه مساوی نتیجه true/false معمولی نمی‌دهد.", fix: "از IS NULL و IS NOT NULL استفاده کن." },
      { mistake: "بدون ORDER BY به ترتیب ردیف‌ها اعتماد می‌کنند.", why: "موتور پایگاه داده ترتیب پیش‌فرض را تضمین نمی‌کند.", fix: "ستون ترتیب و tie-break یکتا را مشخص کن." },
      { mistake: "ورودی کاربر را با الحاق رشته وارد query می‌کنند.", why: "تزریق SQL می‌تواند query را تغییر دهد.", fix: "از prepared/parameterized statement کتابخانه پایگاه داده استفاده کن." },
    ],
    keyPoints: ["WHERE ردیف‌ها را براساس شرط نگه می‌دارد.", "NULL را با IS NULL بررسی کن، نه = NULL.", "ORDER BY ترتیب را تضمین و LIMIT تعداد را محدود می‌کند.", "ورودی را با پارامتر bind کن؛ هرگز رشته query را با ورودی کاربر نساز."],
    exercises: [
      {
        title: "درس‌های کوتاه‌تر از ۲۰ دقیقه",
        description: "عنوان و زمان درس‌هایی را انتخاب کن که زمان مشخصشان کمتر از ۲۰ دقیقه است و از کوتاه‌ترین به بلندترین مرتب کن.",
        starterCode: `-- فیلتر زمان و ترتیب صعودی را بنویس
SELECT title, duration_minutes
FROM lessons;`,
        expectedHint: "WHERE شرط کمتر از ۲۰ و ORDER BY صعودی روی زمان داشته باشد.",
        steps: ["در WHERE شرطی بنویس که مقدار null را کنار بگذارد و زمان را محدود کند.", "ORDER BY duration_minutes ASC را اضافه و برای ترتیب برابر یک ستون دوم انتخاب کن."],
        difficulty: "easy",
      },
      {
        title: "صفحه‌بندی پایدار درس‌ها",
        description: "۱۰ درس دارای slug را براساس order_index و سپس id مرتب کن و ۲۰ ردیف را از offset مشخص برگردان؛ dialect مورد استفاده را در توضیح پروژه بنویس.",
        starterCode: `-- نتیجه پایدار باشد و تعداد ردیف محدود شود
SELECT slug, order_index
FROM lessons
ORDER BY order_index, id
LIMIT 20 OFFSET 20;`,
        expectedHint: "ترتیب دوگانه پایدار و محدودیت/offset واضح باشد؛ در صورت نیاز syntax پایگاه هدف را تطبیق بده.",
        steps: ["ترتیب را با ستون ترتیبی و شناسه یکتا کامل کن.", "مقدار LIMIT/OFFSET را از قرارداد صفحه‌بندی تعیین کن و dialect مقصد را بررسی کن."],
        difficulty: "challenge",
      },
    ],
    summary: "WHERE زیرمجموعه ردیف‌ها را انتخاب می‌کند، ORDER BY ترتیب را قطعی و LIMIT/OFFSET تعداد را کنترل می‌کند. NULL رفتار ویژه دارد و ورودی query باید پارامتری شود.",
    nextLessonHint: "در درس بعد تابع‌های تجمعی، GROUP BY و HAVING را برای خلاصه‌سازی چند ردیف یاد می‌گیری.",
    stuckHints: ["اگر null در نتیجه رفتار عجیب دارد، شرط IS NULL را جدا آزمایش کن.", "اگر pagination ردیف تکراری می‌دهد، ORDER BY را با کلید یکتا پایدار کن."],
    relatedLessonSlug: "sql-relational-model-select",
  },
  {
    slug: "sql-aggregates-group-by",
    title: "تجمع، GROUP BY و HAVING",
    durationMinutes: 20,
    whyItMatters: "گزارش‌ها معمولاً تعداد و میانگین را برای هر دسته می‌خواهند، نه ردیف‌به‌ردیف داده خام. تابع‌های تجمعی و گروه‌بندی، محاسبه را به پایگاه داده می‌سپارند و خلاصه قابل‌استفاده می‌سازند.",
    prerequisites: "WHERE و ORDER BY و مفهوم ستون را از درس قبل بلد باش.",
    content: `تابع‌های تجمعی مثل \`COUNT\`، \`SUM\`، \`AVG\`، \`MIN\` و \`MAX\` چند ردیف را به مقدار خلاصه تبدیل می‌کنند. به‌جز COUNT(*)، بسیاری از این توابع مقدارهای NULL را نادیده می‌گیرند؛ این نکته روی نتیجه میانگین و جمع اثر دارد.

\`GROUP BY\` ردیف‌ها را بر اساس ستون یا چند ستون گروه می‌کند. هر ستون در SELECT که aggregate نیست، باید در گروه‌بندی قرار گیرد (رفتار دقیق برخی موتورهای سهل‌گیر فرق دارد). گروه خروجی یک ردیف برای هر مقدار گروهی دارد.

\`WHERE\` پیش از گروه‌بندی ردیف‌های خام را فیلتر می‌کند؛ \`HAVING\` بعد از گروه‌بندی روی نتیجه aggregate شرط می‌گذارد. اگر شرط به ستون عادی مربوط است، WHERE اغلب گزینه درست‌تر و کاراتر است.

COUNT(*) تعداد ردیف‌ها را می‌شمارد، درحالی‌که COUNT(column) مقدارهای غیر NULL آن ستون را می‌شمارد. alias برای نام نتیجه بگذار و GROUP BY را با ستون‌های SELECT مقایسه کن تا گزارش ambiguity نداشته باشد.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — شمارش درس‌ها در هر دوره",
      explanation: "هر course_id یک گروه می‌شود و COUNT تعداد ردیف‌های همان گروه را می‌شمارد.",
      code: `-- تعداد درس هر دوره را خلاصه می‌کنیم
SELECT course_id, COUNT(*) AS lesson_count
FROM lessons
GROUP BY course_id
ORDER BY lesson_count DESC;`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — شرط پس از گروه‌بندی",
      explanation: "WHERE ردیف خام را محدود می‌کند و HAVING فقط دسته‌هایی را نگه می‌دارد که میانگین زمانشان از حد گذشته است.",
      code: `-- فقط دوره‌های دارای چند درس و میانگین زمان کافی
SELECT course_id, COUNT(*) AS lesson_count,
       AVG(duration_minutes) AS average_minutes
FROM lessons
WHERE duration_minutes IS NOT NULL
GROUP BY course_id
HAVING COUNT(*) >= 3
ORDER BY average_minutes DESC;`,
    },
    mistakes: [
      { mistake: "شرط aggregate را در WHERE می‌نویسند.", why: "WHERE پیش از محاسبه گروه اجرا می‌شود و COUNT/AVG گروه هنوز وجود ندارد.", fix: "برای فیلتر نتیجه گروه از HAVING استفاده کن." },
      { mistake: "ستون عادی SELECTشده را از GROUP BY جا می‌اندازند.", why: "موتور نمی‌داند کدام مقدار ستون را برای گروه بازگرداند.", fix: "هر ستون غیرتجمعی را گروه‌بندی کن یا aggregate مناسب انتخاب کن." },
      { mistake: "COUNT(*) و COUNT(column) را یکسان می‌دانند.", why: "COUNT(column) مقدارهای NULL را نمی‌شمارد.", fix: "براساس نیاز، تعداد ردیف یا تعداد مقدارهای غیر NULL را مشخص کن." },
    ],
    keyPoints: ["COUNT/SUM/AVG/MIN/MAX چند ردیف را خلاصه می‌کنند.", "GROUP BY برای هر ترکیب کلید گروه یک ردیف می‌سازد.", "WHERE ردیف خام و HAVING گروه را فیلتر می‌کند.", "COUNT(*) همه ردیف‌ها و COUNT(column) مقدارهای غیر NULL را می‌شمارد."],
    exercises: [
      {
        title: "آمار درس‌ها براساس دوره",
        description: "برای هر course_id تعداد درس و میانگین duration_minutes را نمایش بده.",
        starterCode: `-- ستون‌های گروه، تعداد و میانگین را انتخاب کن
SELECT course_id
FROM lessons;`,
        expectedHint: "GROUP BY روی course_id باشد و هر دو aggregate alias داشته باشند.",
        steps: ["ستون غیرتجمعی course_id را نگه دار و COUNT و AVG را در SELECT اضافه کن.", "نتیجه را با GROUP BY course_id بساز و aliasها را قابل‌فهم انتخاب کن."],
        difficulty: "easy",
      },
      {
        title: "گزارش دوره‌های پرمحتوا",
        description: "دوره‌هایی را بیاب که دست‌کم ۵ درس دارند و مجموع زمان درس‌هایشان از ۱۲۰ دقیقه بیشتر است؛ بیشترین مجموع اول باشد.",
        starterCode: `-- فیلتر ردیف null و شرط گروهی را جدا بنویس
SELECT course_id
FROM lessons
GROUP BY course_id;`,
        expectedHint: "زمان null پیش از گروه‌بندی حذف شود و شرط count/sum در HAVING قرار گیرد.",
        steps: ["WHERE را برای ردیف‌هایی با duration مشخص به‌کار ببر.", "در HAVING هر دو شرط COUNT و SUM را بنویس و نتیجه را با مجموع نزولی مرتب کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Aggregate چند ردیف را خلاصه می‌کند، GROUP BY دسته می‌سازد و HAVING گروه‌ها را فیلتر می‌کند. تفاوت WHERE پیش از گروه و HAVING پس از گروه را حفظ کن.",
    nextLessonHint: "در درس بعد JOIN جدول‌های مرتبط را به هم وصل می‌کند تا گزارش چندجدولی بسازی.",
    stuckHints: ["هر ستون SELECT را علامت بزن: aggregate است یا باید در GROUP BY باشد؟", "شرط را از خودت بپرس: به ردیف خام مربوط است یا به حاصل گروه؟"],
    relatedLessonSlug: "sql-where-order-limit",
  },
  {
    slug: "sql-joins-relations",
    title: "JOIN و رابطه بین جدول‌ها",
    durationMinutes: 21,
    whyItMatters: "اطلاعات یک موجودیت معمولاً در یک جدول نمی‌ماند؛ نام دوره و نام درس جدا نگه داشته می‌شوند تا تکرار کم شود. JOIN رابطه‌ها را هنگام پرس‌وجو ترکیب می‌کند و گزارش معنادار می‌سازد.",
    prerequisites: "کلید اصلی/خارجی و GROUP BY را در حد پایه بشناس.",
    content: `JOIN ردیف‌های دو جدول را با شرط ارتباطی کنار هم می‌گذارد. معمولاً \`lessons.course_id\` به \`courses.id\` ارجاع می‌دهد. شرط \`ON\` باید رابطه را بیان کند؛ اگر آن را فراموش کنی، حاصل ضرب دکارتی می‌تواند ردیف‌های بسیار زیادی بسازد.

\`INNER JOIN\` فقط جفت‌های مطابق را برمی‌گرداند. \`LEFT JOIN\` همه ردیف‌های سمت چپ را نگه می‌دارد و وقتی match نیست، ستون‌های راست NULL می‌شوند. انتخاب نوع join به سؤال بستگی دارد: آیا رکورد بدون رابطه باید دیده شود؟

نام ستون مشترک را با alias جدول روشن کن، مثل \`c.title\`. اگر چند جدول ستون title دارند، نام مبهم خطا می‌دهد. alias کوتاه و یکدست queryهای طولانی را خواناتر می‌کند.

فیلتر جدول راست در WHERE بعد از LEFT JOIN ممکن است ردیف‌های بدون match را حذف و رفتار را شبیه INNER JOIN کند. اگر می‌خواهی همه والدها بمانند، شرط جدول راست را در ON یا با منطق null مناسب قرار بده.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — نام دوره کنار درس",
      explanation: "شرط ON کلید خارجی درس را به کلید اصلی دوره وصل می‌کند؛ alias نام ستون‌ها را کوتاه می‌سازد.",
      code: `-- عنوان درس و عنوان دوره را در یک نتیجه می‌آوریم
SELECT l.title AS lesson_title, c.title AS course_title
FROM lessons AS l
INNER JOIN courses AS c
  ON l.course_id = c.id;`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — نگه‌داشتن دوره بدون درس",
      explanation: "LEFT JOIN همه دوره‌ها را حفظ می‌کند؛ برای دوره بی‌درس مقدار lesson_id برابر NULL خواهد بود.",
      code: `-- همه دوره‌ها، حتی آن‌هایی که درسی ندارند
SELECT c.title AS course_title, l.id AS lesson_id
FROM courses AS c
LEFT JOIN lessons AS l
  ON l.course_id = c.id
ORDER BY c.title, l.order_index;`,
    },
    mistakes: [
      { mistake: "شرط ON را حذف می‌کنند.", why: "هر ردیف جدول اول با هر ردیف جدول دوم ترکیب می‌شود و نتیجه باد می‌کند.", fix: "کلیدهای مرتبط را در ON بنویس و تعداد نتیجه را با داده‌های کوچک بررسی کن." },
      { mistake: "LEFT JOIN را با شرط جدول راست در WHERE ناخواسته inner می‌کنند.", why: "مقادیر NULL ردیف‌های بدون match شرط را رد می‌کنند.", fix: "شرط راست را در ON بگذار یا منطق NULL را آگاهانه بنویس." },
      { mistake: "ستون مشترک را بدون نام جدول انتخاب می‌کنند.", why: "چند جدول ممکن است ستونی با نام یکسان داشته باشند.", fix: "از alias و نام کامل table.column برای ستون‌های مبهم استفاده کن." },
    ],
    keyPoints: ["JOIN ردیف‌ها را براساس شرط ارتباطی ترکیب می‌کند.", "INNER فقط match و LEFT تمام سمت چپ را نگه می‌دارد.", "ON کلید مرتبط را بیان می‌کند؛ حذفش می‌تواند ضرب دکارتی بسازد.", "فیلتر WHERE روی جدول راست ممکن است رفتار LEFT JOIN را تغییر دهد."],
    exercises: [
      {
        title: "نام درس و دوره",
        description: "با JOIN عنوان درس و نام دوره آن را با aliasهای روشن نمایش بده.",
        starterCode: `-- جدول‌های lessons و courses را به هم وصل کن
SELECT l.title, c.title
FROM lessons AS l
JOIN courses AS c
  ON l.course_id = c.id;`,
        expectedHint: "عنوان‌ها alias مستقل داشته باشند و رابطه course_id/id استفاده شود.",
        steps: ["هر دو جدول را alias بده تا ستون‌ها قابل‌تشخیص باشند.", "ستون‌های موردنیاز را انتخاب و برای هر title نام خروجی جدا تعریف کن."],
        difficulty: "easy",
      },
      {
        title: "فهرست دوره‌های بدون درس هم‌زمان",
        description: "همه دوره‌ها را همراه تعداد درس نمایش بده، حتی اگر تعدادشان صفر باشد؛ نتیجه براساس تعداد نزولی مرتب شود.",
        starterCode: `-- LEFT JOIN و شمارش شناسه درس را ترکیب کن
SELECT c.id, c.title
FROM courses AS c
LEFT JOIN lessons AS l
  ON l.course_id = c.id
GROUP BY c.id, c.title;`,
        expectedHint: "COUNT روی l.id برای دوره بدون match باید صفر بدهد و دوره‌ها حفظ شوند.",
        steps: ["برای حفظ همه دوره‌ها از LEFT JOIN استفاده کن.", "COUNT(l.id) را به SELECT بیفزا و با GROUP BY روی کلیدهای دوره خلاصه کن؛ ترتیب را براساس تعداد نزولی قرار بده."],
        difficulty: "challenge",
      },
    ],
    summary: "JOIN جدول‌های مرتبط را با ON پیوند می‌دهد؛ INNER فقط match و LEFT همه سمت چپ را نگه می‌دارد. aliasها و جای شرط، معنای نتیجه را تغییر می‌دهند.",
    nextLessonHint: "در درس بعد INSERT/UPDATE/DELETE و تراکنش را می‌آموزیم تا داده را امن و کنترل‌شده تغییر دهی.",
    stuckHints: ["اگر ردیف‌ها ناگهان زیاد شدند، شرط ON و یکتایی کلید را بررسی کن.", "اگر دوره‌های بدون درس ناپدید شدند، شرط جدول راست را از WHERE به ON منتقل کن."],
    relatedLessonSlug: "sql-aggregates-group-by",
  },
  {
    slug: "sql-mutations-transactions",
    title: "INSERT، UPDATE، DELETE و تراکنش",
    durationMinutes: 22,
    whyItMatters: "خواندن داده کافی نیست؛ برنامه باید رکورد بسازد یا تغییر دهد. دستورهای mutation بی‌شرط می‌توانند همه جدول را خراب کنند؛ تراکنش اجازه می‌دهد چند تغییر مرتبط یک واحد موفق یا ناموفق باشند.",
    prerequisites: "SELECT، شرط WHERE و رابطه کلیدها را بلد باش.",
    content: `\`INSERT INTO\` ردیف تازه می‌سازد. بهتر است نام ستون‌ها را صریح بنویسی تا ترتیب فیزیکی جدول روی query اثر نگذارد. مقدارها را با پارامترهای prepared statement ارسال کن، به‌ویژه وقتی داده از کاربر می‌آید.

\`UPDATE\` مقدار ستون‌های ردیف موجود را تغییر می‌دهد و \`DELETE\` ردیف حذف می‌کند. هر دو معمولاً به WHERE نیاز دارند. پیش از اجرا همان WHERE را در SELECT امتحان کن تا تعداد و هویت هدف‌ها روشن باشد.

تراکنش چند دستور را با هم commit یا rollback می‌کند. اگر ثبت سفارش و کم‌کردن موجودی باید هر دو انجام شوند، تراکنش جلوی نیمه‌کاره‌ماندن را می‌گیرد. در پایان موفق commit و در failure rollback انجام بده؛ سطح isolation و رفتار جزئی را براساس موتور دیتابیس بخوان.

DELETE رکورد را حذف می‌کند و \`ON DELETE\` در foreign key می‌تواند زنجیره حذف ایجاد کند. قبل از طراحی cascade پیامد را بفهم. برای داده‌ای که باید تاریخچه‌اش بماند، soft-delete یا archive می‌تواند مناسب‌تر باشد.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — INSERT با ستون‌های مشخص",
      explanation: "ستون‌ها صریح‌اند و مقدارها به همان ترتیب در یک ردیف جدید قرار می‌گیرند.",
      code: `-- یک درس تازه با مقدارهای مشخص می‌سازیم
INSERT INTO lessons (course_id, slug, title, duration_minutes)
VALUES (1, 'sql-basics', 'آشنایی با SQL', 18);`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — تغییر و حذف مشروط",
      explanation: "WHERE فقط یک ردیف مشخص را هدف می‌گیرد؛ پیش از mutation باید همان شرط با SELECT بررسی شود.",
      code: `-- ابتدا هدف را بررسی کن
SELECT id, title FROM lessons WHERE slug = 'sql-basics';

-- سپس همان ردیف را تغییر بده
UPDATE lessons
SET duration_minutes = 20
WHERE slug = 'sql-basics';`,
    },
    mistakes: [
      { mistake: "UPDATE یا DELETE را بدون WHERE اجرا می‌کنند.", why: "دستور تمام ردیف‌های جدول را تغییر یا حذف می‌کند.", fix: "شرط را ابتدا با SELECT آزمایش کن و در transaction/محیط امن اجرا کن." },
      { mistake: "مقدار ورودی را در SQL string الحاق می‌کنند.", why: "مقدار می‌تواند ساختار query را تغییر دهد و SQL injection بسازد.", fix: "از parameterized/prepared statement و API امن driver استفاده کن." },
      { mistake: "چند دستور مرتبط را بدون transaction اجرا می‌کنند.", why: "شکست میانی بخشی از تغییر را ثبت و داده ناسازگار باقی می‌گذارد.", fix: "عملیات واحد را در transaction قرار بده و خطا را با rollback مدیریت کن." },
    ],
    keyPoints: ["INSERT ردیف می‌سازد؛ ستون‌ها را صریح نام ببر.", "UPDATE و DELETE بدون WHERE می‌توانند کل جدول را تغییر دهند.", "ورودی را parameterize کن و SQL را با رشته‌سازی نساز.", "تراکنش مجموعه تغییرهای مرتبط را commit یا rollback می‌کند."],
    exercises: [
      {
        title: "افزودن دوره تازه",
        description: "یک دوره با slug یکتا، عنوان فارسی، level و زبان به جدول courses اضافه کن؛ نام ستون‌ها را صریح تعیین کن.",
        starterCode: `-- ستون‌ها را مشخص و مقدارهای نمونه را وارد کن
INSERT INTO courses
VALUES ();`,
        expectedHint: "هر مقدار با ستون متناظر هماهنگ و slug یکتا باشد.",
        steps: ["schema جدول را ببین و فقط فیلدهای لازم را انتخاب کن.", "نام ستون‌ها را در INSERT مشخص و مقدارها را به همان ترتیب بده؛ syntax VALUES را با dialect پروژه تطبیق بده."],
        difficulty: "easy",
      },
      {
        title: "اصلاح گروهی با safety check",
        description: "مدت درس‌های یک دوره را بر اساس قاعده جدید اصلاح کن؛ ابتدا تعداد هدف را SELECT کن، سپس UPDATE مشروط را داخل تراکنش اجرا و در صورت بررسی نامطلوب rollback کن.",
        starterCode: `-- طرح تراکنش را با dialect دیتابیس پروژه بنویس
BEGIN;

-- ابتدا query بررسی هدف را بنویس
SELECT id, duration_minutes
FROM lessons
WHERE course_id = 1;

-- UPDATE مشروط را کامل کن`,
        expectedHint: "فقط ردیف‌های course_id هدف تغییر کنند و در صورت بررسی نامطلوب تراکنش commit نشود.",
        steps: ["WHERE دقیق را در SELECT اجرا و تعداد/محتوای هدف را با انتظار مقایسه کن.", "همان شرط را به UPDATE منتقل کن، ردیف‌های تغییرکرده را بررسی و فقط در صورت صحت COMMIT کن؛ در غیر این صورت ROLLBACK."],
        difficulty: "challenge",
      },
    ],
    summary: "INSERT/UPDATE/DELETE داده را تغییر می‌دهند؛ WHERE و parameterization ایمنی را می‌سازند. Transaction تغییرهای مرتبط را یکجا ثبت یا لغو می‌کند.",
    nextLessonHint: "در درس پایانی schema، کلیدها، constraint و index را برای پروژه کاتالوگ دوره طراحی می‌کنیم.",
    stuckHints: ["اگر تعداد ردیف تغییرکرده غیرمنتظره است، تراکنش را rollback و شرط را با SELECT آزمایش کن.", "اگر متن ورودی شامل quote است، از placeholder پارامتری driver استفاده کن."],
    relatedLessonSlug: "sql-joins-relations",
  },
  {
    slug: "sql-schema-indexes-project",
    title: "Schema، constraint، index و پروژه پایانی",
    durationMinutes: 24,
    whyItMatters: "schema خوب داده نامعتبر را از همان مرز ذخیره‌سازی رد می‌کند و رابطه را مستند می‌سازد. Index پرس‌وجوی پرتکرار را سریع‌تر می‌کند، اما هزینه نوشتن و فضای دیسک دارد؛ انتخاب آن باید براساس query واقعی باشد.",
    prerequisites: "جدول، JOIN، aggregate و mutation را از دوره مرور کن.",
    content: `\`CREATE TABLE\` جدول و ستون‌هایش را تعریف می‌کند. \`PRIMARY KEY\` هر ردیف را یکتا شناسایی می‌کند؛ \`FOREIGN KEY\` رابطه با جدول دیگر را تضمین می‌کند. \`NOT NULL\`، \`UNIQUE\` و \`CHECK\` قیدهای داده را در خود پایگاه enforce می‌کنند.

طراحی رابطه‌ای از تکرار اطلاعات می‌کاهد. نام دوره را در هر درس تکرار نکن؛ شناسه دوره را به‌عنوان foreign key نگه دار و هنگام گزارش با JOIN عنوان را بگیر. نرمال‌سازی تا حد مناسب، update anomaly را کاهش می‌دهد اما schema را براساس مصرف واقعی طراحی کن.

Index ساختار کمکی برای یافتن ردیف‌هاست. index روی فیلدی که در WHERE/JOIN پرتکرار می‌آید می‌تواند خواندن را سریع کند، اما هر index فضای ذخیره و هزینه INSERT/UPDATE/DELETE دارد. چندستونی بودن و ترتیب ستون‌های index به query وابسته است؛ قبل و بعد از افزودن، plan را اندازه بگیر.

پروژه پایانی یک کاتالوگ آموزشی است: courses، lessons و enrollments، کلیدهای اصلی/خارجی، یکتایی slug، query فهرست/گزارش، و mutation امن. Migration باید تغییر schema را نسخه‌بندی کند؛ پیش از اعمال روی داده موجود نسخه پشتیبان بگیر. SQL این دوره در Lab فعلی اجرا نمی‌شود.`,
    codeExample: {
      language: "sql",
      caption: "مثال ساده — جدول و قیدها",
      explanation: "کلید اصلی شناسه را یکتا می‌کند و CHECK/NOT NULL قواعد پایه را در دیتابیس enforce می‌کنند.",
      code: `-- جدول درس با کلید و محدودیت داده
CREATE TABLE lessons (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0)
);`,
    },
    secondCodeExample: {
      language: "sql",
      caption: "مثال دوم — کلید خارجی و index",
      explanation: "هر درس باید به دوره معتبر متصل شود؛ index روی کلید خارجی برای پرس‌وجوی درس‌های دوره می‌تواند مفید باشد.",
      code: `-- دوره منبع رابطه است
CREATE TABLE courses (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE lessons (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id),
  title TEXT NOT NULL
);

-- این index فقط پس از بررسی query workload اضافه می‌شود
CREATE INDEX lessons_course_idx ON lessons(course_id);`,
    },
    mistakes: [
      { mistake: "محدودیت داده را فقط در فرم برنامه بررسی می‌کنند.", why: "داده می‌تواند از مسیر دیگری وارد شود و پایگاه داده ردیف ناسازگار می‌پذیرد.", fix: "قواعدی مانند NOT NULL, UNIQUE, CHECK و FOREIGN KEY را در schema هم تعریف کن." },
      { mistake: "برای هر ستون index می‌سازند.", why: "نوشتن کندتر و storage بیشتر می‌شود، بدون آنکه query لزوماً سریع شود.", fix: "query پرتکرار را اندازه‌گیری و execution plan را بررسی کن؛ index را برای الگوی دسترسی بساز." },
      { mistake: "تغییر schema را دستی و بدون migration اعمال می‌کنند.", why: "محیط توسعه و production از هم جدا می‌شوند و مسیر ارتقا قابل‌تکرار نیست.", fix: "تغییر را migration نسخه‌بندی‌شده بنویس و قبل از اجرا داده موجود را پشتیبان بگیر." },
    ],
    keyPoints: ["PRIMARY KEY ردیف را مشخص و FOREIGN KEY رابطه را برقرار می‌کند.", "NOT NULL، UNIQUE و CHECK قواعد را در پایگاه داده تضمین می‌کنند.", "Index خواندن بعضی queryها را سریع و نوشتن را پرهزینه‌تر می‌کند.", "Migration تغییر schema را قابل‌تکرار و نسخه‌بندی‌پذیر می‌کند."],
    exercises: [
      {
        title: "جدول دوره با constraint",
        description: "جدول courses بساز که id کلید اصلی، slug یکتا و غیرخالی، title ضروری و lesson_count غیرمنفی باشد.",
        starterCode: `-- جدول courses و قیدهای کلیدی را تعریف کن
CREATE TABLE courses (
  id INTEGER PRIMARY KEY
);`,
        expectedHint: "slug، title و شمار درس constraint مناسب داشته باشند.",
        steps: ["هر فیلد را با نوع، nullability و یکتایی موردنیاز فهرست کن.", "CHECK را برای شمار غیرمنفی اضافه و تعریف را با dialect هدف اجرا/بازبینی کن."],
        difficulty: "easy",
      },
      {
        title: "پروژه نهایی: مدل کاتالوگ دوره",
        description: "schema سه جدول courses، lessons و enrollments بساز؛ کلیدهای خارجی و uniqueها را تعریف، گزارش دوره‌های دارای درس را با JOIN/GROUP BY تهیه و تغییرهای schema را با migration ثبت کن.",
        starterCode: `-- CREATE TABLE courses (...)
-- CREATE TABLE lessons (...)
-- CREATE TABLE enrollments (...)

-- سپس گزارش JOIN و GROUP BY را بنویس`,
        expectedHint: "مدل از تکرار عنوان دوره در هر درس جلوگیری و رابطه‌های نامعتبر را رد کند؛ migration باید بدون حذف داده اعمال شود.",
        steps: ["کلیدها و رابطه‌ها را روی کاغذ طراحی کن و پیش از نوشتن query قیدهای یکتا/خارجی را مشخص کن.", "schema را در migration افزایشی ثبت کن، گزارش JOIN/GROUP BY را بنویس و insertهای معتبر/نامعتبر را آزمایش کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Schema با کلید و constraint سازگاری داده را حفظ می‌کند، index بر اساس query واقعی بهینه می‌شود و migration تغییر را نسخه‌بندی می‌کند. پروژه کاتالوگ رابطه‌ها را با گزارش SQL ترکیب می‌کند.",
    nextLessonHint: "پس از SQL، الگوریتم و ساختار داده به تو کمک می‌کنند هزینه پردازش و روش حل مسئله را فراتر از query بررسی کنی.",
    stuckHints: ["اگر constraint جلوی insert را می‌گیرد، خطا را بخوان و relation/unique را اصلاح کن؛ constraint را بی‌دلیل حذف نکن.", "اگر index سرعت را بهتر نکرد، query plan و ترتیب ستون‌های index را بررسی کن."],
    relatedLessonSlug: "sql-mutations-transactions",
  },
]);
