import { defineLessons } from "./shared";

export const typescriptLessons = defineLessons("typescript", [
  {
    slug: "typescript-types-and-inference",
    title: "TypeScript و استنتاج نوع",
    durationMinutes: 18,
    whyItMatters: "در JavaScript بسیاری از خطاهای داده تا زمان اجرا پنهان می‌مانند. TypeScript نوع‌های برنامه را پیش از اجرا بررسی می‌کند و قرارداد داده را در ویرایشگر روشن می‌سازد؛ این کمک‌یار مهمی برای refactor و همکاری تیمی است.",
    prerequisites: "JavaScript، متغیر، تابع و object را بشناس؛ TypeScript در این دوره فقط نمایش داده می‌شود و Runner آن آماده نیست.",
    content: `TypeScript زبان جدا از JavaScript runtime نیست؛ یک superset تایپ‌شده است که کدش با ابزار build به JavaScript تبدیل می‌شود. در مرورگر یا Node.js معمولاً فایل TypeScript خام را مستقیم اجرا نمی‌کنی، مگر محیطی که compiler/loader آن را پشتیبانی کند.

Compiler می‌تواند نوع را از مقدار آغازین **استنتاج** کند. وقتی \`const count = 3\` می‌نویسی، مقدار و نوع روشن است؛ اما برای پارامتر تابع معمولاً باید نوع را صریح بنویسی تا قرارداد ورودی مشخص باشد. Annotation پس از نام می‌آید و بعد از \`:\` نوع را می‌نویسیم.

پیکربندی \`tsconfig.json\` قواعد پروژه را مشخص می‌کند. حالت \`strict\` بررسی دقیق‌تری فعال می‌کند و خطاهای بیشتری را زودتر آشکار می‌سازد. خاموش‌کردن بررسی برای عبور از یک خطا معمولاً بدهی فنی می‌سازد؛ خطای نوع را به‌عنوان اطلاعاتی درباره قرارداد داده بخوان.

TypeScript نوع‌ها را عمدتاً در زمان کامپایل بررسی می‌کند؛ اطلاعات نوع در JavaScript نهایی پاک می‌شود. بنابراین annotation به‌تنهایی ورودی شبکه را در زمان اجرا اعتبارسنجی نمی‌کند. داده خارجی همچنان باید از نظر ساختار و مقدار بررسی شود.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — annotation و استنتاج",
      explanation: "نوع score از مقدار اولیه استنتاج می‌شود؛ پارامتر ورودی تابع به‌صورت صریح number است.",
      code: `const courseName: string = "TypeScript";
let score = 12; // نوع number از مقدار استنتاج می‌شود

function addPoint(current: number): number {
  // خروجی تابع نیز بخشی از قرارداد است
  return current + 1;
}

console.log(courseName, addPoint(score));`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — پیکربندی سخت‌گیرانه",
      explanation: "strict بررسی‌های مهم را یکجا روشن می‌کند؛ در پروژه واقعی تنظیمات compiler در tsconfig ثبت می‌شوند.",
      code: `const compilerSettings = {
  target: "ES2022",
  module: "ESNext",
  strict: true,
  noEmit: true,
} as const;

// تنظیم strict در پروژه جلوی بعضی خطاهای نوعی را زودتر می‌گیرد
console.log(compilerSettings.target, compilerSettings.strict);`,
    },
    mistakes: [
      { mistake: "فکر می‌کنند TypeScript بدون تبدیل در مرورگر اجرا می‌شود.", why: "مرورگر عموماً JavaScript را اجرا می‌کند و annotationهای نوع در خروجی حذف می‌شوند.", fix: "پروژه را با compiler یا build tool پیکربندی کن و فایل خروجی JavaScript را اجرا کن." },
      { mistake: "برای هر مقدار نوع را دستی می‌نویسند یا همه‌جا any می‌گذارند.", why: "annotationهای زائد نویز می‌سازند و any بخش بزرگی از بررسی نوع را خاموش می‌کند.", fix: "از استنتاج قابل‌اعتماد استفاده کن و نوع ورودی/مرز داده را صریح مشخص کن." },
      { mistake: "خطای compiler را با خاموش‌کردن strict پنهان می‌کنند.", why: "خطاهای محتمل زمان اجرا در کل پروژه دوباره نامرئی می‌شوند.", fix: "نوع مقدار را بررسی و قرارداد مناسب را تعریف کن؛ strict را فقط با تصمیم آگاهانه تغییر بده." },
    ],
    keyPoints: ["TypeScript به JavaScript تبدیل می‌شود و نوع‌ها زمان اجرا را عوض نمی‌کنند.", "Compiler اغلب نوع مقدار اولیه را استنتاج می‌کند.", "پارامترهای تابع به قرارداد نوع صریح نیاز دارند.", "strict خطاهای بیشتری را زودتر آشکار می‌کند اما ورودی runtime را اعتبارسنجی نمی‌کند."],
    exercises: [
      {
        title: "تابع تخمین زمان مطالعه",
        description: "تابعی با پارامترهای تعداد صفحه و سرعت صفحه در دقیقه تعریف کن که زمان مطالعه را به‌صورت number برگرداند.",
        starterCode: `function estimateMinutes(pages: number, pagesPerMinute: number): number {
  // نتیجه را با نوع number برگردان
}`,
        expectedHint: "پارامترها و خروجی تابع نوع number داشته باشند و محاسبه مقدار عددی برگرداند.",
        steps: ["واحد ورودی‌ها را روشن کن؛ سرعت تعداد صفحه در هر دقیقه است.", "تعداد صفحه را بر سرعت تقسیم کن و نتیجه را از تابع return بده."],
        difficulty: "easy",
      },
      {
        title: "مدل خلاصه پیشرفت",
        description: "نوع و تابعی تعریف کن که تعداد درس‌های کامل و کل را بگیرد، درصد پیشرفت را محاسبه کند و برای کل صفر تقسیم بر صفر نداشته باشد.",
        starterCode: `function progressPercent(completed: number, total: number): number {
  // حالت total صفر و محاسبه درصد را پوشش بده
}`,
        expectedHint: "نوع پارامترها و نتیجه صریح باشد و total=0 خروجی قابل‌تعریف داشته باشد.",
        steps: ["ابتدا قرارداد خروجی برای دوره بدون درس را انتخاب و شرط total را بررسی کن.", "در حالت معمول completed را نسبت به total به درصد تبدیل و چند مقدار نمونه را typecheck کن."],
        difficulty: "challenge",
      },
    ],
    summary: "TypeScript نوع‌ها را هنگام build بررسی و در JavaScript نهایی حذف می‌کند. از inference برای مقدار روشن و از annotation برای مرزهای مهم مثل پارامتر تابع بهره ببر.",
    nextLessonHint: "در درس بعد primitive، union و literal type را می‌آموزی تا مقدارهای مجاز را دقیق‌تر تعریف کنی.",
    stuckHints: ["اگر نوع از مقدار روشن است، اجازه بده compiler آن را استنتاج کند.", "اگر خطا در ورودی شبکه است، بدان نوع compile-time کافی نیست و باید runtime validation هم انجام شود."],
    relatedLessonSlug: "objects",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "typescript-unions-and-narrowing",
    title: "نوع‌های پایه، Union و محدودسازی نوع",
    durationMinutes: 19,
    whyItMatters: "داده واقعی همیشه یک شکل ثابت ندارد؛ پاسخ می‌تواند موفق، خطا یا خالی باشد. Union type این حالت‌ها را صریح می‌کند و narrowing اجازه می‌دهد قبل از دسترسی به ویژگی، نوع دقیق هر مسیر را ثابت کنی.",
    prerequisites: "باید نوع‌دهی و annotation ساده TypeScript را بلد باشی.",
    content: `نوع‌های پایه شامل \`string\`، \`number\`، \`boolean\` و \`null\` هستند. Union با \`|\` می‌گوید مقدار می‌تواند یکی از چند نوع باشد. مثلاً \`string | number\` تا زمانی که نوع محدود نشود، اجازه استفاده از متدهای ویژه هیچ‌کدام را نمی‌دهد.

**Narrowing** فرایند محدودکردن نوع در یک شاخه است. \`typeof value === "string"\` نوع را محدود می‌کند؛ شرط \`value !== null\` هم null را حذف می‌کند. TypeScript از ساختار شرط برای اثبات اینکه دسترسی امن است استفاده می‌کند.

Literal type مقدارهای خاص را می‌پذیرد؛ \`type Status = "loading" | "success" | "error"\` تنها همین سه رشته را مجاز می‌کند. این برای وضعیت‌های محدود و actionهای رابط مناسب‌تر از string آزاد است.

در شرطی که همه حالت‌ها را پوشش می‌دهد، می‌توان از never برای exhaustiveness check استفاده کرد. اگر بعداً حالت جدید اضافه شود، compiler شاخه فراموش‌شده را نشان می‌دهد. Union را فقط وقتی واقعی است به کار ببر و برای هر حالت رفتار مشخص بنویس.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — محدود کردن union",
      explanation: "پس از typeof، TypeScript در شاخه string اجازه trim می‌دهد؛ شاخه number محاسبه عددی انجام می‌دهد.",
      code: `function formatValue(value: string | number): string {
  if (typeof value === "string") {
    // در این شاخه value از نوع string است
    return value.trim();
  }
  return value.toFixed(2);
}`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — وضعیت محدود با literal union",
      explanation: "سه وضعیت مجازند؛ شرط سه‌گانه هر کدام را به متن متناظر تبدیل می‌کند.",
      code: `type LoadState = "loading" | "success" | "error";

// هر مقدار ممکن را به یک پیام مشخص تبدیل می‌کنیم
function messageFor(state: LoadState): string {
  if (state === "loading") return "در حال دریافت";
  if (state === "success") return "داده آماده است";
  return "دریافت ناموفق بود";
}`,
    },
    mistakes: [
      { mistake: "پس از تعریف union بدون narrowing به ویژگی خاص یکی از نوع‌ها دسترسی می‌گیرند.", why: "مقدار ممکن است نوع دیگری داشته باشد و متد موردنظر در همه حالت‌ها موجود نیست.", fix: "با typeof، شرط null یا discriminator نوع را قبل از استفاده محدود کن." },
      { mistake: "برای وضعیت محدود string آزاد تعریف می‌کنند.", why: "غلط املایی یا وضعیت نامعتبر نیز از نظر compiler قابل‌قبول می‌شود.", fix: "literal union یا enum متناسب با نیاز بساز و حالت‌ها را صریح نگه دار." },
      { mistake: "حالت null را فراموش می‌کنند.", why: "در strictNullChecks مقدار تهی عضو جداگانه‌ای است و دسترسی مستقیم امن نیست.", fix: "null را با شرط جدا کن و حالت نبودن مقدار را در رابط/منطق مشخص کن." },
    ],
    keyPoints: ["Union با | چند نوع مجاز را تعریف می‌کند.", "پیش از استفاده از قابلیت خاص نوع، آن را با guard محدود کن.", "Literal type مجموعه مقدارهای دقیق را محدود می‌کند.", "حالت‌های union را کامل پوشش بده تا تغییر آینده قابل‌تشخیص شود."],
    exercises: [
      {
        title: "قالب‌دهی رشته یا عدد",
        description: "تابعی بنویس که مقدار string یا number بگیرد؛ رشته را trim و عدد را با دو رقم اعشار به رشته تبدیل کند.",
        starterCode: `function formatLabel(value: string | number): string {
  // نوع را محدود و رشته برگردان
}`,
        expectedHint: "هر شاخه از متد متناسب با نوع استفاده کند و خروجی تابع string باشد.",
        steps: ["با typeof شاخه رشته و عدد را جدا کن.", "برای رشته trim و برای عدد toFixed(2) را به‌کار ببر و هر دو مسیر را return کن."],
        difficulty: "easy",
      },
      {
        title: "مدل وضعیت درخواست exhaustive",
        description: "نوع وضعیت را به loading، success همراه داده و error همراه پیام تبدیل کن؛ تابع پیام‌دهنده باید هر variant را پوشش دهد.",
        starterCode: `type RequestState =
  | { status: "loading" }
  | { status: "success"; count: number }
  | { status: "error"; message: string };

function describe(state: RequestState): string {
  // براساس status نوع را محدود کن
}`,
        expectedHint: "هر حالت status متن مناسب داشته باشد و داده فقط در شاخه‌ای خوانده شود که آن را تعریف می‌کند.",
        steps: ["در نوع union یک discriminator ثابت به نام status برای هر variant قرار بده.", "با switch مقدار status را بررسی و در هر شاخه فقط ویژگی‌های همان variant را بخوان."],
        difficulty: "challenge",
      },
    ],
    summary: "Union type حالت‌های ممکن را بیان می‌کند و narrowing با شرط نوع دقیق را در هر شاخه مشخص می‌سازد. Literal/discriminated union خطای مقدار نامعتبر و شاخه جاافتاده را کم می‌کند.",
    nextLessonHint: "در درس بعد نوع تابع، پارامتر اختیاری و callback را برای قرارداد دقیق رفتار یاد می‌گیری.",
    stuckHints: ["نوع union را همان‌طور که compiler می‌بیند بخوان و بررسی کن چه عملیات‌هایی بین همه اعضا مشترک‌اند.", "برای object union یک ویژگی ثابت مثل status بساز تا شاخه‌ها واضح شوند."],
    relatedLessonSlug: "typescript-types-and-inference",
  },
  {
    slug: "typescript-function-types",
    title: "نوع تابع و امضای ورودی/خروجی",
    durationMinutes: 18,
    whyItMatters: "تابع‌ها مرز اصلی همکاری بین بخش‌های برنامه‌اند. امضای نوع روشن می‌کند چه ورودی پذیرفته می‌شود و چه نتیجه‌ای تضمین است؛ این موضوع به‌ویژه برای callbackها و APIهای مشترک ارزش دارد.",
    prerequisites: "تابع JavaScript، پارامتر، return و union type را بلد باش.",
    content: `برای تابع می‌توان نوع پارامترها و خروجی را پس از پرانتز مشخص کرد؛ \`(price: number): number\` امضایی ساده است. Compiler بدنه را با خروجی اعلام‌شده مقایسه می‌کند و فراخوانی نادرست را گزارش می‌دهد.

نوع تابع را می‌توان به‌صورت alias تعریف کرد: \`type Formatter = (value: string) => string\`. چنین aliasی برای callback تکراری مفید است و قرارداد را در چند تابع مشترک می‌کند. در تعریف خود تابع از syntax تابع معمولی یا arrow بهره ببر.

پارامتر اختیاری با \`?\` مشخص می‌شود و داخل بدنه ممکن است undefined باشد؛ مقدار پیش‌فرض راه دیگری برای ساخت مقدار معتبر است. پارامتر rest آرایه‌ای از مقدارهای یک نوع دریافت می‌کند. ترتیب پارامترهای اجباری و اختیاری را خوانا نگه دار.

نوع خروجی را همیشه compiler می‌تواند استنتاج کند، اما در تابع‌های عمومی یا APIهای مهم annotation خوانایی را بهتر می‌کند. اگر تابع هیچ مقدار معناداری برنمی‌گرداند، نوع \`void\` است. پرهیز از any در callbackها باعث می‌شود مزیت بررسی نوع حفظ شود.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — پارامتر و خروجی تابع",
      explanation: "نوع‌های ورودی و خروجی در امضا روشن‌اند و استفاده رشته‌ای از متغیر عددی خطا می‌شود.",
      code: `function calculateTax(price: number, rate: number): number {
  // مقدار محاسبه‌شده را برمی‌گردانیم
  return price * rate;
}

const tax = calculateTax(100, 0.09);`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — نوع callback",
      explanation: "Formatter قرارداد همه تابع‌های قالب‌دهنده را مشخص می‌کند و array.map خروجی رشته‌ای می‌سازد.",
      code: `type Formatter = (value: number) => string;

const asCurrency: Formatter = (value) => {
  // نوع value از امضای Formatter استنتاج می‌شود
  return ` + "`${value.toFixed(2)} یورو`" + `;
};

const labels = [10, 25].map(asCurrency);`,
    },
    mistakes: [
      { mistake: "نوع پارامتر را حذف می‌کنند و noImplicitAny خطا می‌دهد.", why: "Compiler نمی‌تواند قرارداد ورودی را حدس بزند یا هر ورودی را امن فرض کند.", fix: "نوع پارامتر را مشخص یا callback را در زمینه‌ای با نوع استنتاج‌شده تعریف کن." },
      { mistake: "پارامتر اختیاری را بدون بررسی استفاده می‌کنند.", why: "پارامتر ممکن است undefined باشد.", fix: "مقدار پیش‌فرض تعیین کن یا پیش از استفاده وجود مقدار را محدود کن." },
      { mistake: "نوع خروجی را با نوع اجرای تابع اشتباه می‌گیرند.", why: "annotation قرارداد compile-time است و تضمین‌کننده درستی منطق نیست.", fix: "علاوه بر typecheck، منطق را با ورودی مرزی و آزمون رفتاری بررسی کن." },
    ],
    keyPoints: ["امضای تابع نوع پارامتر و نتیجه را بیان می‌کند.", "Type alias برای callbackهای تکراری خوانایی می‌سازد.", "پارامتر اختیاری ممکن است undefined باشد؛ پیش‌فرض یا guard لازم است.", "void یعنی تابع نتیجه معنادار برای فراخواننده برنمی‌گرداند."],
    exercises: [
      {
        title: "تابع تبدیل دما",
        description: "تابعی بساز که مقدار Celsius را به Fahrenheit تبدیل کند و خروجی number بدهد.",
        starterCode: `function toFahrenheit(celsius: number): number {
  // فرمول تبدیل را پیاده کن
}`,
        expectedHint: "فرمول F = C × 9 / 5 + 32 باشد؛ ورودی صفر خروجی ۳۲ بدهد.",
        steps: ["پارامتر و خروجی را number تعریف کن.", "فرمول تبدیل را به‌ترتیب اجرا و مقدار را return کن؛ ورودی صفر و ۱۰۰ را امتحان کن."],
        difficulty: "easy",
      },
      {
        title: "سامانه قالب‌بندی قابل‌جایگزینی",
        description: "نوع callback تعریف کن که درس را بگیرد و متن بسازد؛ تابع گزارش‌ساز آرایه درس‌ها و formatter اختیاری را دریافت و خروجی را با map تولید کند.",
        starterCode: `type Lesson = { title: string; minutes: number };
type LessonFormatter = (lesson: Lesson) => string;

function makeReport(lessons: Lesson[], format?: LessonFormatter): string[] {
  // formatter پیش‌فرض و map را اضافه کن
}`,
        expectedHint: "formatter جایگزین اختیاری باشد و تابع همیشه رشته‌هایی برای هر درس برگرداند.",
        steps: ["یک formatter پیش‌فرض بساز که از title و minutes استفاده کند.", "formatter ورودی یا پیش‌فرض را انتخاب کن و با map برای هر درس رشته بساز."],
        difficulty: "challenge",
      },
    ],
    summary: "نوع تابع ورودی‌ها و خروجی را به قرارداد قابل‌بررسی تبدیل می‌کند. Callback و پارامتر اختیاری را با نوع دقیق تعریف کن و همچنان رفتار را با آزمون بررسی کن.",
    nextLessonHint: "در درس بعد type alias، interface و readonly را برای مدل‌کردن objectهای دامنه به‌کار می‌بریم.",
    stuckHints: ["اگر پارامتر اختیاری خطا دارد، به نوع union آن با undefined توجه کن.", "اگر callback any شده، امضای تابع را به‌صورت alias صریح کن."],
    relatedLessonSlug: "typescript-unions-and-narrowing",
  },
  {
    slug: "typescript-object-types-interfaces",
    title: "Object type، interface و readonly",
    durationMinutes: 20,
    whyItMatters: "داده‌های برنامه معمولاً مجموعه‌ای از ویژگی‌های مرتبط هستند. مدل نوعی خوب مانع دسترسی به کلید اشتباه می‌شود و باعث می‌شود شکل داده در تابع‌ها، APIها و فایل‌های مختلف یکسان فهمیده شود.",
    prerequisites: "Object و آرایه در JavaScript و union و نوع تابع در TypeScript را بلد باش.",
    content: `می‌توان شکل object را با \`type\` یا \`interface\` تعریف کرد. هر دو برای ساخت قرارداد شیء رایج‌اند؛ interface به‌سادگی قابل گسترش/ادغام است، type alias می‌تواند union و intersection هم تعریف کند. در بسیاری از مدل‌های معمول، تفاوت عملی آن‌ها کم است؛ قرارداد تیم را دنبال کن.

ویژگی اختیاری با \`?\` نوشته می‌شود و خواندنش مقدار undefined را ممکن می‌کند. ویژگی readonly اجازه می‌دهد آن را پس از ساخت مقداردهی کنی اما از طریق آن نوع دوباره انتساب ندهی. readonly کاملاً immutability runtime ایجاد نمی‌کند؛ فقط بررسی زمان کامپایل است.

TypeScript از سازگاری ساختاری استفاده می‌کند: مقدار وقتی با نوع سازگار است که ویژگی‌های موردنیاز را داشته باشد، نه اینکه حتماً از کلاس خاصی ساخته شده باشد. این انعطاف برای objectها مناسب است اما گاهی مقدارهای اضافی یا optional را باید جداگانه مدیریت کرد.

برای داده پیچیده، نوع‌های کوچک و ترکیب‌پذیر بساز. به‌جای objectی با ده‌ها ویژگی اختیاری، شاید union از چند variant واقعی نیاز باشد. نوع، مدل دامنه را توصیف می‌کند؛ آن را به شکلی بساز که رفتارهای نامعتبر سخت‌تر قابل‌نمایش باشند.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — interface برای دوره",
      explanation: "ویژگی‌های الزامی در قرارداد مشخص‌اند و optional summary می‌تواند undefined باشد.",
      code: `// قرارداد نوعی یک دوره را تعریف می‌کنیم
interface Course {
  readonly id: string;
  title: string;
  minutes: number;
  summary?: string;
}

const course: Course = {
  id: "css-basics",
  title: "CSS",
  minutes: 110,
};`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — union مدل‌های مجزا",
      explanation: "هر status ویژگی‌های مرتبط خود را دارد؛ discriminator باعث می‌شود در شاخه درست به message دسترسی بگیری.",
      code: `type Result =
  | { status: "ok"; count: number }
  | { status: "error"; message: string };

function describeResult(result: Result): string {
  if (result.status === "error") {
    // این شاخه فقط message دارد
    return result.message;
  }
  return ` + "`تعداد: ${result.count}`" + `;
}`,
    },
    mistakes: [
      { mistake: "همه ویژگی‌ها را اختیاری می‌کنند تا خطا رفع شود.", why: "نوع دیگر تضمین نمی‌کند داده ضروری در زمان مصرف وجود دارد.", fix: "ویژگی‌های الزامی را نگه دار و حالت‌های واقعی را با union مدل کن." },
      { mistake: "readonly را محافظت runtime می‌دانند.", why: "این قید در زمان کامپایل است و به‌تنهایی شیء را در JavaScript منجمد نمی‌کند.", fix: "برای امنیت اجرایی در صورت نیاز Object.freeze یا مرزهای داده مناسب را جدا در نظر بگیر." },
      { mistake: "interface را inheritance عمیق می‌کنند.", why: "مدل از جزئیات پدرهای متعدد وابسته و تغییرش پرریسک می‌شود.", fix: "نوع‌های کوچک را ترکیب کن و از نیاز واقعی مصرف‌کننده شروع کن." },
    ],
    keyPoints: ["interface و type alias شکل object را مدل می‌کنند و هرکدام کاربردهای گسترده‌تری دارند.", "? ویژگی را اختیاری می‌کند؛ مصرف‌کننده باید نبودنش را مدیریت کند.", "readonly محدودیت زمان کامپایل است، نه freeze زمان اجرا.", "Discriminated union حالت‌های داده را با ویژگی مشترک و مقدارهای محدود جدا می‌کند."],
    exercises: [
      {
        title: "نوع پروفایل دانشجو",
        description: "interfaceای با شناسه readonly، نام اجباری، رشته اجباری و ایمیل اختیاری تعریف کن؛ یک مقدار معتبر از آن بساز.",
        starterCode: `interface Student {
  // ویژگی‌های لازم و اختیاری را تعریف کن
}

const student: Student = {
  // مقدار نمونه معتبر بساز
};`,
        expectedHint: "شناسه و نام/رشته وجود داشته باشند و نبود ایمیل هنوز مقدار را معتبر کند.",
        steps: ["ویژگی‌های لازم را بدون ? و ویژگی اختیاری را با ? بنویس.", "شناسه را readonly کن و object نمونه را با همه ویژگی‌های اجباری بساز."],
        difficulty: "easy",
      },
      {
        title: "مدل وضعیت پرداخت",
        description: "نوع union برای pending، paid و failed بساز؛ paid شامل receiptId و failed شامل reason باشد و تابع هر حالت را بدون دسترسی نامعتبر توصیف کند.",
        starterCode: `type Payment =
  | { status: "pending" }
  | { status: "paid"; receiptId: string }
  | { status: "failed"; reason: string };

function paymentMessage(payment: Payment): string {
  // حالت‌ها را با status محدود کن
}`,
        expectedHint: "هر variant ویژگی مختص خود را داشته باشد و تابع همه statusها را پوشش دهد.",
        steps: ["در هر عضو union یک status literal بگذار و ویژگی‌های اختصاصی را فقط همان‌جا تعریف کن.", "با switch روی status نوع را محدود و پیام را از ویژگی درست بساز."],
        difficulty: "challenge",
      },
    ],
    summary: "Object type قرارداد شکل داده است و optional/readonly نقش ویژگی را دقیق‌تر می‌کند. Discriminated union برای مدل‌کردن variantهای واقعی از مجموعه بزرگی از فیلدهای اختیاری امن‌تر است.",
    nextLessonHint: "در درس بعد generics را می‌آموزی تا تابع‌ها و نوع‌های قابل‌بازاستفاده را بدون از دست دادن اطلاعات نوع بسازی.",
    stuckHints: ["اگر ویژگی ممکن است وجود نداشته باشد، optional را هنگام خواندن با شرط مدیریت کن.", "اگر چند شکل داده داری، یک discriminator مشترک مثل status اضافه و شاخه‌ها را محدود کن."],
    relatedLessonSlug: "typescript-function-types",
  },
  {
    slug: "typescript-generics",
    title: "Generics و نوع‌های قابل‌بازاستفاده",
    durationMinutes: 20,
    whyItMatters: "تابع‌های utility اغلب با شکل‌های مختلف داده کار می‌کنند. اگر به‌جای generic از any استفاده کنی، اطلاعات نوع از بین می‌رود؛ generic رفتار قابل‌بازاستفاده را حفظ می‌کند و نوع ورودی را به خروجی پیوند می‌دهد.",
    prerequisites: "تابع، object type و type alias را بشناس.",
    content: `Generic پارامتر نوعی می‌گیرد که هنگام استفاده با نوع واقعی جایگزین می‌شود. نماد \`<T>\` قرارداد نام‌گذاری رایج است، اما T فقط نامی است و می‌توان نام روشن‌تری انتخاب کرد. یک تابع identity با generic همان نوعی را برمی‌گرداند که گرفته است.

Generic زمانی ارزش دارد که رابطه نوع‌ها مهم باشد. اگر تابع هر ورودی را به any تبدیل کند، compiler دیگر نمی‌تواند بگوید خروجی چه ویژگی‌هایی دارد. Generic این وابستگی را حفظ می‌کند؛ مثلاً \`Array<T>\` می‌داند عضوهای آرایه همگی از یک نوع‌اند.

می‌توان generic را با \`extends\` محدود کرد تا فقط نوع‌هایی پذیرفته شوند که ویژگی لازم را دارند. این constraint اجازه دسترسی امن به کلید مشخص می‌دهد. constraint را از نیاز واقعی بساز؛ محدودیت‌های غیرضروری generic را انعطاف‌ناپذیر می‌کنند.

برای API پاسخ‌ها می‌توان نوع \`ApiResponse<T>\` ساخت که data از نوع T و status مشخص دارد. Generics ابزار پیشرفته‌اند، اما هدفشان خوانایی و رابطه نوعی است؛ اگر type parameter فقط یک‌بار و بی‌فایده استفاده می‌شود، نوع ساده‌تر انتخاب کن.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — تابع generic identity",
      explanation: "نوع T در فراخوانی استنتاج می‌شود و خروجی همان نوع ورودی را حفظ می‌کند.",
      code: `function identity<T>(value: T): T {
  // همان مقدار را با همان نوع بازمی‌گردانیم
  return value;
}

const courseTitle = identity("CSS");
const lessonCount = identity(12);`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — generic با constraint",
      explanation: "K فقط کلیدهایی از T می‌تواند باشد؛ خروجی هم نوع ویژگی انتخاب‌شده را حفظ می‌کند.",
      code: `function getProperty<T, K extends keyof T>(item: T, key: K): T[K] {
  // کلید باید واقعاً از نوع item باشد
  return item[key];
}

const lesson = { title: "آرایه‌ها", minutes: 15 };
const title = getProperty(lesson, "title");`,
    },
    mistakes: [
      { mistake: "برای هر نوع ورودی any می‌گذارند.", why: "خروجی و دسترسی به ویژگی‌ها دیگر بررسی نمی‌شود.", fix: "Generic را برای پیوند نوع ورودی و خروجی تعریف کن." },
      { mistake: "Generic را بیش‌ازحد پیچیده می‌کنند.", why: "چند type parameter و conditional type ممکن است خواندن قرارداد را از مصرف‌کننده دشوارتر کند.", fix: "ساده‌ترین generic را که رابطه واقعی نوع‌ها را بیان می‌کند انتخاب کن." },
      { mistake: "به ویژگی generic دسترسی می‌گیرند که constraint آن تضمین نکرده است.", why: "T ممکن است هر نوعی باشد و آن ویژگی در همه مقدارها وجود نداشته باشد.", fix: "با extends محدودیت دقیق یا keyof دسترسی را در امضا تضمین کن." },
    ],
    keyPoints: ["Generic نوع را به‌صورت پارامتر به تابع یا ساختار می‌دهد.", "T می‌تواند در ورودی/خروجی رابطه نوعی را حفظ کند.", "extends constraint دسترسی‌های مجاز را تضمین می‌کند.", "Generic برای بازاستفاده دقیق است، نه جایگزین خودکار هر نوع ساده."],
    exercises: [
      {
        title: "تابع نخستین عضو",
        description: "تابع generic بساز که آرایه T بگیرد و نخستین عضو یا undefined برگرداند، بدون اینکه نوع عضو از دست برود.",
        starterCode: `function first<T>(items: T[]): T | undefined {
  // عضو نخست یا نبودن مقدار را برگردان
}`,
        expectedHint: "ورودی آرایه T و خروجی T | undefined باشد.",
        steps: ["T را در امضای تابع تعریف کن و به عضوهای آرایه اعمال کن.", "از اندیس صفر مقدار را بخوان؛ نوع خروجی را طوری بنویس که آرایه خالی هم پوشش داده شود."],
        difficulty: "easy",
      },
      {
        title: "دریافت امن ویژگی با کلید generic",
        description: "تابع getField بساز که object و یکی از کلیدهای واقعی آن را بگیرد و نوع همان ویژگی را برگرداند؛ سپس با دو نوع ویژگی متفاوت آن را استفاده کن.",
        starterCode: `function getField<T, K extends keyof T>(item: T, key: K): T[K] {
  // ویژگی را امن برگردان
}

const lesson = { title: "TypeScript", minutes: 18 };`,
        expectedHint: "کلید نامعتبر در زمان typecheck پذیرفته نشود و نوع خروجی با کلید انتخابی هماهنگ باشد.",
        steps: ["K را به keyof T محدود کن تا فقط کلیدهای واقعی قابل‌استفاده باشند.", "خروجی را به شکل T[K] تعریف و تابع را با title و minutes فراخوانی کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Generic رابطه نوعی ورودی و خروجی را حفظ می‌کند و کد قابل‌بازاستفاده را بدون any امن نگه می‌دارد. Constraint برای تضمین ویژگی یا کلید لازم به‌کار می‌رود.",
    nextLessonHint: "در درس پایانی type guard، unknown و مدل پروژه‌ای را کنار هم می‌گذاریم تا ورودی ناشناخته را امن به نوع دامنه تبدیل کنیم.",
    stuckHints: ["اگر T برای تابع چیزی اضافه نمی‌کند، ساده‌سازی امضا را در نظر بگیر.", "اگر compiler اجازه ویژگی را نمی‌دهد، constraint را طوری تعریف کن که وجود آن ویژگی ثابت شود."],
    relatedLessonSlug: "typescript-object-types-interfaces",
  },
  {
    slug: "typescript-unknown-type-guards-project",
    title: "unknown، Type Guard و پروژه پایانی",
    durationMinutes: 23,
    whyItMatters: "داده JSON، localStorage و ورودی کاربر در آغاز قابل‌اعتماد و تایپ‌شده نیست. تبدیل آن‌ها به نوع داخلی بدون بررسی می‌تواند خطا را از مرحله کامپایل به زمان اجرا منتقل کند؛ type guard مرز داده را ایمن می‌کند.",
    prerequisites: "Union، narrowing، object type و generic را مرور کن.",
    content: `نوع \`unknown\` برای مقداری است که هنوز شکلش را نمی‌دانیم. برخلاف any، نمی‌توان روی unknown هر عملی انجام داد؛ ابتدا باید با guard آن را محدود کرد. این انتخاب برای داده‌ای که از بیرون وارد می‌شود، امن‌تر است.

Type guard یک شرط یا تابع است که نوع را برای compiler ثابت می‌کند. \`typeof\` برای primitive، \`Array.isArray\` برای آرایه، و بررسی null/ویژگی‌ها برای object کمک می‌کند. برای داده API، فقط \`as Course\` نوشتن بررسی واقعی نیست؛ assertion compiler را قانع می‌کند اما داده را تغییر یا validate نمی‌کند.

نوع‌های discriminated و تابع parser می‌توانند JSON خام را به مدل داخلی تبدیل کنند: اگر فیلدهای لازم وجود ندارند، خطای روشن بده؛ اگر معتبرند، نوع مشخص را برگردان. این جداسازی مرز بیرونی و منطق دامنه را قابل‌آزمون‌تر می‌کند.

پروژه پایانی دوره یک کاتالوگ درس تایپ‌شده است: مدل Course/Module، union وضعیت بارگذاری، generic برای پاسخ API و parser برای unknown. ساختار build واقعی TypeScript لازم دارد؛ قطعه‌های این صفحه برای خواندن‌اند، نه اجرای آزمایشگاهی.`,
    codeExample: {
      language: "typescript",
      caption: "مثال ساده — narrowing مقدار unknown",
      explanation: "ابتدا نوع primitive محدود می‌شود؛ دسترسی به متد رشته فقط در شاخه معتبر انجام می‌گیرد.",
      code: `function safeText(value: unknown): string {
  if (typeof value === "string") {
    // پس از guard مقدار قطعاً رشته است
    return value.trim();
  }
  return "";
}`,
    },
    secondCodeExample: {
      language: "typescript",
      caption: "مثال دوم — اعتبارسنجی مرز JSON",
      explanation: "پیش از دسترسی به title، null و object بررسی می‌شوند؛ خروجی تابع نوع guard است.",
      code: `type Course = { title: string; minutes: number };

function isCourse(value: unknown): value is Course {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  // هر فیلد را در زمان اجرا بررسی می‌کنیم
  return typeof record.title === "string" && typeof record.minutes === "number";
}`,
    },
    mistakes: [
      { mistake: "از any برای JSON ناشناخته استفاده می‌کنند.", why: "دسترسی نامعتبر به فیلدها از compiler عبور می‌کند و خطا در اجرا ظاهر می‌شود.", fix: "داده را unknown نگه دار و با parser یا type guard اعتبارسنجی کن." },
      { mistake: "type assertion را اعتبارسنجی واقعی می‌دانند.", why: "as Course فقط به compiler می‌گوید فرض کن؛ ساختار runtime را بررسی نمی‌کند.", fix: "نوع و مقدار فیلدهای لازم را در زمان اجرا چک کن و در صورت ناسازگاری خطا بده." },
      { mistake: "type guard فقط وجود یک فیلد را می‌سنجد.", why: "نوع ادعاشده ممکن است ویژگی‌های لازم دیگری داشته باشد که معتبر نیستند.", fix: "همه ویژگی‌های ضروری و نوع‌هایشان را بررسی و تست‌های مثبت/منفی بنویس." },
    ],
    keyPoints: ["unknown برای داده با شکل نامعلوم از any امن‌تر است.", "Type guard قبل از دسترسی مقدار را محدود می‌کند.", "Type assertion داده runtime را اعتبارسنجی نمی‌کند.", "پروژه نهایی مدل داده، union وضعیت، generic و parser را ترکیب می‌کند."],
    exercises: [
      {
        title: "اعتبارسنجی نام ورودی",
        description: "تابعی بنویس که unknown بگیرد؛ فقط اگر رشته باشد trim کند و رشته معتبر برگرداند، در غیر این صورت پیام خالی بدهد.",
        starterCode: `function normalizeName(value: unknown): string {
  // نوع را محدود و سپس پاک‌سازی کن
}`,
        expectedHint: "روی unknown بدون narrowing متد رشته‌ای فراخوانی نشود.",
        steps: ["با typeof نوع ورودی را بررسی کن.", "در شاخه رشته trim را اجرا و در بقیه حالت‌ها خروجی پیش‌فرض بده."],
        difficulty: "easy",
      },
      {
        title: "پروژه نهایی: parser کاتالوگ",
        description: "نوع Lesson را تعریف و type guard بساز که unknown را به درس معتبر تبدیل کند؛ آرایه‌ای از داده‌های خام را پالایش و فهرست درس‌های معتبر را با عنوان و مدت گزارش کن.",
        starterCode: `type Lesson = { id: string; title: string; minutes: number };

function isLesson(value: unknown): value is Lesson {
  // object، null و هر سه فیلد را بررسی کن
}

function buildReport(values: unknown[]): string[] {
  // داده‌ها را اعتبارسنجی و گزارش بساز
}`,
        expectedHint: "داده نامعتبر وارد خروجی نشود و فیلدها فقط پس از type guard خوانده شوند.",
        steps: ["type guard را برای object غیر null و نوع دقیق id/title/minutes کامل کن.", "آرایه را با type predicate فیلتر و سپس map کن؛ نمونه‌های معتبر و نامعتبر را جدا آزمایش کن."],
        difficulty: "challenge",
      },
    ],
    summary: "unknown مرز ورود داده خارجی را امن می‌کند و type guard شکل معتبر را در runtime می‌سنجد. پروژه نهایی مدل‌ها و parser را به کاتالوگ تایپ‌شده پیوند می‌دهد.",
    nextLessonHint: "با پایان TypeScript می‌توانی سراغ Node.js بروی تا JavaScript/TypeScript را در سمت سرور و ابزارهای خط فرمان به‌کار ببری.",
    stuckHints: ["اگر TypeScript به unknown اجازه دسترسی نمی‌دهد، ابتدا guard لازم را بنویس.", "اگر assertion وسوسه‌کننده است، بررسی کن آیا داده واقعی از ورودی خارجی باید validate شود."],
    relatedLessonSlug: "typescript-generics",
  },
]);
