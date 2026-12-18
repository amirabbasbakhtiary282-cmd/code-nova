import { defineLessons } from "./shared";

export const reactLessons = defineLessons("react", [
  {
    slug: "react-components-and-jsx",
    title: "React و مؤلفه‌های JSX",
    durationMinutes: 19,
    whyItMatters: "صفحه‌های بزرگ از بخش‌های تکرارشونده مثل سربرگ، کارت و فرم ساخته می‌شوند. React رابط را به مؤلفه‌های مستقل تقسیم می‌کند تا هر بخش را جدا بفهمی و تغییر بدهی؛ JSX نوشتن ساختار نزدیک به کد رابط را ممکن می‌کند.",
    prerequisites: "آشنایی با HTML، CSS، تابع و متغیرهای JavaScript لازم است؛ React در این دوره صرفاً نمایش کد است و Runner آزمایشگاهی برایش فعال نیست.",
    content: `React کتابخانه‌ای برای ساخت رابط کاربری با مؤلفه‌های قابل‌ترکیب است. مؤلفه معمولاً تابعی است که ورودی می‌گیرد و توصیفی از رابط برمی‌گرداند. به‌جای آنکه کل صفحه را یکجا دست‌کاری کنی، هر بخش را به قطعه‌ای با مسئولیت روشن می‌شکنی.

JSX نگارشی شبیه HTML درون JavaScript است، اما HTML خام نیست. در JSX ویژگی \`className\` به‌جای \`class\` می‌آید، عنصرها باید درست بسته شوند و مقدارهای JavaScript داخل آکولاد نوشته می‌شوند. ابزار build آن را به فراخوانی‌های React تبدیل می‌کند.

نام مؤلفه React با حرف بزرگ آغاز می‌شود؛ نام کوچک معمولاً به‌عنوان تگ HTML تفسیر می‌شود. خروجی تابع باید یک درخت معتبر JSX باشد. می‌توان چند عنصر را داخل یک والد یا Fragment قرار داد، بی‌آنکه wrapper اضافی وارد DOM شود.

کدهای این دوره برای فهم معماری React نمایش داده می‌شوند و در آزمایشگاه فعلی اجرا نمی‌شوند؛ اجرای واقعی JSX به bundler و وابستگی React نیاز دارد. کد کامل پروژه باید در محیط React ساخته و اجرا شود، نه در پنل HTML/JS ساده.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — نخستین مؤلفه",
      explanation: "تابع با حرف بزرگ آغاز می‌شود و یک عنصر JSX به‌عنوان رابط برمی‌گرداند.",
      code: `function Welcome() {
  // مؤلفه یک بخش معنایی از رابط را برمی‌گرداند
  return <h1>سلام، به کدنوا خوش آمدی</h1>;
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — ترکیب چند عنصر",
      explanation: "Fragment چند عنصر را کنار هم نگه می‌دارد اما wrapper اضافه‌ای در DOM تولید نمی‌کند.",
      code: `function CourseIntro() {
  return (
    <>
      {/* تیتر و توضیح یک بخش از صفحه را می‌سازند */}
      <h2>یادگیری CSS</h2>
      <p>از جعبه مدل تا چیدمان واکنش‌گرا.</p>
    </>
  );
}`,
    },
    mistakes: [
      { mistake: "نام مؤلفه را با حرف کوچک شروع می‌کنند.", why: "React نام کوچک را به‌عنوان عنصر HTML می‌خواند و مؤلفه را فراخوانی نمی‌کند.", fix: "برای مؤلفه نام PascalCase مثل CourseCard انتخاب کن." },
      { mistake: "ویژگی class را مثل HTML می‌نویسند.", why: "class واژه رزروشده JavaScript است و JSX از className استفاده می‌کند.", fix: "ویژگی‌های JSX را با نام‌های React، از جمله className، بنویس." },
      { mistake: "عنصرها را ناقص یا با والدهای ضربدری می‌بندند.", why: "JSX باید درخت معتبر بسازد؛ خطای ساختاری مانع کامپایل می‌شود.", fix: "هر عنصر را ببند و خواهرها را در یک والد یا Fragment قرار بده." },
    ],
    keyPoints: ["React رابط را با مؤلفه‌های تابعی و قابل‌ترکیب سازمان می‌دهد.", "JSX syntax extension است و دقیقاً HTML نیست.", "نام مؤلفه با حرف بزرگ آغاز می‌شود.", "کد React فعلاً فقط نمایش داده می‌شود و داخل Lab اجرا نمی‌شود."],
    exercises: [
      {
        title: "ساخت مؤلفه معرفی",
        description: "تابع ProfileIntro بساز که یک عنوان و یک پاراگراف JSX برگرداند.",
        starterCode: `function ProfileIntro() {
  // رابط معرفی را برگردان
}`,
        expectedHint: "تابع باید یک درخت JSX معتبر با عنوان و پاراگراف برگرداند.",
        steps: ["نام تابع را با حرف بزرگ شروع کن تا React آن را مؤلفه بداند.", "یک والد JSX بساز و دو عنصر فرزند را داخل return قرار بده."],
        difficulty: "easy",
      },
      {
        title: "صفحه خوش‌آمد مؤلفه‌ای",
        description: "مؤلفه‌ای بساز که سربرگ صفحه، بخش توضیح و فهرست سه نکته را با ساختار JSX و بدون divهای بی‌دلیل ترکیب کند.",
        starterCode: `function LearningPage() {
  return (
    // بخش‌های معنایی را اینجا قرار بده
  );
}`,
        expectedHint: "یک ریشه معتبر شامل header، main، heading، paragraph و فهرست ساخته شود.",
        steps: ["عنصر ریشه را انتخاب کن و بخش‌های معنایی صفحه را به ترتیب در آن بچین.", "فهرست را با ul/li بساز و همه تگ‌ها را ببند؛ JSX را در ابزار build پروژه React بررسی کن."],
        difficulty: "challenge",
      },
    ],
    summary: "مؤلفه React تابعی است که رابط را برمی‌گرداند و JSX نحو فشرده‌ای برای ساخت درخت رابط است. JSX باید معتبر باشد و برای اجرا به محیط واقعی React نیاز دارد.",
    nextLessonHint: "در درس بعد props را می‌آموزیم تا یک مؤلفه را با داده‌های ورودی قابل‌بازاستفاده کنیم.",
    stuckHints: ["اگر JSX خطا می‌دهد، عنصرهای باز و بسته و وجود یک ریشه را بررسی کن.", "اگر React تگ را نمی‌شناسد، مطمئن شو نام مؤلفه با حرف بزرگ شروع شده است."],
    relatedLessonSlug: "objects",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-props-and-composition",
    title: "Props و ترکیب مؤلفه‌ها",
    durationMinutes: 18,
    whyItMatters: "کارت دوره را لازم نیست برای هر دوره از نو بسازی. Props داده را از والد به فرزند می‌فرستد و composition رابط‌های قابل‌بازاستفاده را از چند مؤلفه ساده کنار هم می‌سازد.",
    prerequisites: "باید مؤلفه تابعی و objectها را از JavaScript بشناسی.",
    content: `Props ورودی‌های یک مؤلفه‌اند؛ هنگام استفاده از مؤلفه، ویژگی‌ها به تابع فرزند می‌رسند. معمولاً آن‌ها را از آرگومان props یا با destructuring می‌خوانیم. والد مسئول داده است و فرزند آن را نمایش می‌دهد.

Props را در مؤلفه فرزند تغییر نده. داده از بالا به پایین جریان دارد و props باید همچون ورودی تابع خوانده شود. اگر به داده قابل‌تغییر نیاز داری، state را در سطح مالک آن قرار بده و تابع تغییر را طبق قرارداد به فرزند بده.

می‌توان مقدار پیش‌فرض برای prop اختیاری تعریف کرد و \`children\` را برای محتوای توکار دریافت کرد. composition یعنی مؤلفه عمومی را با محتوای متفاوت داخل مؤلفه والد استفاده کنی؛ این اغلب از ساخت یک مؤلفه عظیم با چندین شرط بهتر است.

در JavaScript خام، ساختار داده‌ها قرارداد را نشان می‌دهد. پروژه TypeScript می‌تواند نوع Props را هم صریح کند؛ درس TypeScript به این موضوع می‌پردازد. انتخاب سطح درست داده مهم است: چیزی را prop کن که والد واقعاً کنترل می‌کند و چیزی را state کن که همین مؤلفه تغییرش می‌دهد.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — کارت از props",
      explanation: "عنوان و مدت از والد وارد می‌شوند و مؤلفه فقط آن‌ها را نمایش می‌دهد.",
      code: `function LessonCard({ title, minutes }) {
  // مؤلفه ورودی را تغییر نمی‌دهد، فقط رندر می‌کند
  return <article><h2>{title}</h2><p>{minutes} دقیقه</p></article>;
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — استفاده از children",
      explanation: "قالب پنل مستقل از محتوای داخلی است و والد محتوا را بین تگ‌های Panel قرار می‌دهد.",
      code: `function Panel({ title, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {/* محتوای فرزند در جایگاه children رندر می‌شود */}
      <div>{children}</div>
    </section>
  );
}

function HelpPanel() {
  return <Panel title="راهنما"><p>تمرین را گام‌به‌گام حل کن.</p></Panel>;
}`,
    },
    mistakes: [
      { mistake: "فرزند props را مستقیم تغییر می‌دهد.", why: "این کار جریان داده یک‌طرفه را می‌شکند و رفتار والد و فرزند ناسازگار می‌شود.", fix: "مقدار را فقط بخوان؛ برای تغییر، state را در مالک داده نگه دار و callback تعریف کن." },
      { mistake: "برای داده ثابت درون مؤلفه prop اضافی می‌سازند.", why: "قرارداد مؤلفه بزرگ و پیچیده می‌شود بی‌آنکه reuse بیشتری به‌دست آید.", fix: "فقط داده‌ای را prop کن که والد باید تعیین یا تغییر دهد." },
      { mistake: "متغیر children را تعریف می‌کنند اما در خروجی نمی‌گذارند.", why: "محتوای بین تگ‌های مؤلفه به صفحه نمی‌رسد.", fix: "{children} را در محل معنایی و مناسب در JSX رندر کن." },
    ],
    keyPoints: ["Props ورودی مؤلفه‌اند و از والد به فرزند می‌رسند.", "Props را در فرزند تغییر نمی‌دهیم.", "children محتوای توکار را در جایگاه دلخواه نشان می‌دهد.", "Composition مؤلفه‌های ساده را برای ساخت رابط بزرگ کنار هم می‌گذارد."],
    exercises: [
      {
        title: "کارت درس با داده ورودی",
        description: "LessonSummary را طوری تعریف کن که title، duration و level را از props بگیرد و در article نشان دهد.",
        starterCode: `function LessonSummary({ title, duration, level }) {
  // مقدارهای props را نمایش بده
}`,
        expectedHint: "یک article با عنوان درس و دو ویژگی ورودی در خروجی باشد.",
        steps: ["نام ویژگی‌ها را در آرگومان تابع با destructuring دریافت کن.", "هر مقدار را داخل JSX در عنصر معنایی مناسب نمایش بده."],
        difficulty: "easy",
      },
      {
        title: "کتابخانه مؤلفه‌های صفحه دوره",
        description: "مؤلفه CoursePage را از Hero، LessonList و Panel ترکیب کن؛ Panel باید children بگیرد و همان قالب را برای دو محتوای متفاوت استفاده کند.",
        starterCode: `function Panel({ title, children }) {
  // قالب پنل و جایگاه children را بساز
}

function CoursePage() {
  // مؤلفه‌ها را ترکیب کن
}`,
        expectedHint: "مؤلفه‌ها مسئولیت جدا داشته باشند و یک Panel با محتوای متفاوت بیش از یک بار استفاده شود.",
        steps: ["قالب عمومی Panel را از محتوای خاص دوره جدا کن.", "در CoursePage مؤلفه‌ها را ترکیب کن و از children برای محتوای داخلی پنل استفاده کن."],
        difficulty: "challenge",
      },
    ],
    summary: "Props داده را از والد به فرزند می‌رساند و children محتوای توکار را قابل‌ترکیب می‌کند. ورودی را تغییر نده و مرز مسئولیت والد و فرزند را روشن نگه دار.",
    nextLessonHint: "در درس بعد state را با useState می‌سازیم تا رابط به تعامل کاربر واکنش نشان دهد.",
    stuckHints: ["برای هر مقدار بپرس کدام مؤلفه مالک آن است و کدام فقط نمایش‌دهنده است.", "اگر children خالی است، آن را در JSX فرزند رندر کن و بررسی کن والد بین تگ باز و بسته محتوا دارد."],
    relatedLessonSlug: "objects",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-state-usestate",
    title: "State و useState",
    durationMinutes: 20,
    whyItMatters: "شماره‌گیر، باز/بسته بودن منو و متن فرم با تعامل کاربر تغییر می‌کنند. State منبع حقیقت این مقدارهاست؛ به‌روزرسانی آن React را وادار می‌کند رابط هماهنگ با داده تازه را دوباره محاسبه کند.",
    prerequisites: "Props و توابع arrow را بلد باش؛ state برای داده‌ای است که در طول عمر مؤلفه تغییر می‌کند.",
    content: `Hook \`useState\` یک مقدار state و تابع به‌روزرسانی آن را می‌دهد. مقدار اولیه هنگام mount استفاده می‌شود. وقتی setter را صدا می‌زنی، React رندر دوباره برنامه‌ریزی می‌کند؛ خود متغیر محلی در تابع مؤلفه را دستی تغییر نده.

به‌روزرسانی state ممکن است batch شود و مقدار فعلی که در همان closure دیده می‌شود تازه نشود. وقتی مقدار بعدی به مقدار قبلی وابسته است، شکل تابعی setter را بنویس: \`setCount((previous) => previous + 1)\`. این روش از اتکا به مقدار کهنه جلوگیری می‌کند.

اگر state یک object یا array است، آن را mutate نکن. شیء تازه با spread بساز یا آرایه تازه با map/filter ایجاد کن. React تغییر مرجع را برای تشخیص به‌روزرسانی اهمیت می‌دهد؛ mutate کردن همان شیء ممکن است رابط مورد انتظار را نسازد.

State را در نزدیک‌ترین مالک مشترک نگه دار. اگر دو خواهر به یک مقدار نیاز دارند، آن را به والد مشترک منتقل کن و از طریق props پایین بفرست. این الگو را lifting state up می‌نامند و از نسخه‌های ناسازگار یک مقدار جلوگیری می‌کند.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — شمارنده",
      explanation: "useState مقدار آغاز و setter می‌دهد؛ کلیک setter را فراخوانی و رندر تازه ایجاد می‌کند.",
      code: `import { useState } from "react";

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button onClick={() => setCount((value) => value + 1)}>
      {/* متن دکمه همیشه از state می‌آید */}
      شمارش: {count}
    </button>
  );
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — به‌روزرسانی immutable یک object",
      explanation: "setter شیء تازه می‌سازد و فقط ویژگی موردنظر را تغییر می‌دهد؛ سایر ویژگی‌ها از spread حفظ می‌شوند.",
      code: `import { useState } from "react";

function ProfileName() {
  const [profile, setProfile] = useState({ name: "رها", city: "فرانکفورت" });
  const rename = () => {
    // شیء قبلی را تغییر نمی‌دهیم
    setProfile((current) => ({ ...current, name: "رها نادری" }));
  };
  return <button onClick={rename}>{profile.name} — {profile.city}</button>;
}`,
    },
    mistakes: [
      { mistake: "متغیر state را مستقیم تغییر می‌دهند.", why: "تغییر متغیر محلی setter را خبر نمی‌کند و React الزاماً رندر تازه نمی‌سازد.", fix: "همیشه setter مربوط به useState را صدا بزن." },
      { mistake: "برای state وابسته به مقدار قبلی، مقدار ثابت داخل setter می‌گذارند.", why: "چند به‌روزرسانی پشت‌سرهم ممکن است از یک snapshot کهنه استفاده کنند.", fix: "از شکل تابعی setter استفاده کن و مقدار پیشین را ورودی callback بگیر." },
      { mistake: "آرایه یا object state را درجا mutate می‌کنند.", why: "مرجع تغییر نمی‌کند و React نمی‌تواند تغییر را به‌درستی ردیابی کند.", fix: "با spread، map یا filter یک مقدار تازه بساز و آن را به setter بده." },
    ],
    keyPoints: ["useState مقدار آغاز و تابع setter برمی‌گرداند.", "setter به‌روزرسانی را به React اعلام می‌کند و رندر تازه می‌سازد.", "برای مقدار وابسته به state قبلی، شکل تابعی setter را به‌کار ببر.", "آرایه و object را immutable به‌روزرسانی کن و state را نزد مالک مشترک نگه دار."],
    exercises: [
      {
        title: "شمارنده مطالعه",
        description: "مؤلفه‌ای بساز که با هر کلیک شمارنده دقیقه مطالعه یک واحد زیاد شود و متن دکمه مقدار را نشان دهد.",
        starterCode: `function StudyCounter() {
  // state عددی بساز و دکمه را برگردان
}`,
        expectedHint: "کلیک‌ها state را تغییر دهند و مقدار تازه روی دکمه دیده شود.",
        steps: ["useState را با مقدار آغاز صفر تعریف کن.", "تابع onClick را به setter وصل کن و مقدار تازه را از callback تابعی بساز."],
        difficulty: "easy",
      },
      {
        title: "ویرایش فهرست یادداشت‌ها",
        description: "state آرایه‌ای از یادداشت‌ها را نگه دار؛ با فرم یادداشت تازه اضافه کن و با دکمه هر مورد حذف شود، بدون آنکه آرایه قبلی mutate شود.",
        starterCode: `function Notes() {
  // state آرایه، افزودن و حذف immutable را پیاده کن
}`,
        expectedHint: "افزودن با ساخت آرایه تازه انجام شود و حذف با filter همان آرایه را تغییر ندهد.",
        steps: ["مالکیت state را در Notes نگه دار و برای افزودن از spread استفاده کن.", "برای حذف، filter را با شناسه یادداشت به‌کار ببر و مقدار تازه را به setter بده."],
        difficulty: "challenge",
      },
    ],
    summary: "State مقدار متغیر رابط را نگه می‌دارد و setter رندر تازه را برنامه‌ریزی می‌کند. از mutation پرهیز کن و هنگام وابستگی به مقدار قبلی از updater تابعی استفاده کن.",
    nextLessonHint: "در درس بعد رویدادهای JSX و ورودی کنترل‌شده را می‌سازیم تا state از طریق فرم به‌روز شود.",
    stuckHints: ["اگر UI تغییر نمی‌کند، مطمئن شو setter فراخوانی شده، نه اینکه متغیر state مستقیم بازنویسی شود.", "اگر update از مقدار کهنه استفاده می‌کند، setter را به شکل callback بنویس."],
    relatedLessonSlug: "objects",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-events-and-controlled-forms",
    title: "رویدادها و فرم کنترل‌شده",
    durationMinutes: 20,
    whyItMatters: "فرم‌ها ورودی اصلی داده‌اند و باید میان آنچه کاربر می‌بیند و state برنامه هماهنگی باشد. ورودی کنترل‌شده امکان اعتبارسنجی و بازخورد دقیق می‌دهد و رفتار فرم را قابل‌آزمون می‌کند.",
    prerequisites: "useState، تابع و رویداد submit در JavaScript را بشناس.",
    content: `در JSX رویدادها با نام camelCase مانند \`onClick\` و \`onChange\` نوشته می‌شوند و مقدارشان تابع است، نه رشته کد. تابع handler را به‌عنوان مرجع بده؛ \`onClick={save()}\` آن را هنگام رندر اجرا می‌کند و معمولاً اشتباه است.

در ورودی کنترل‌شده، مقدار input از state می‌آید و onChange آن state را به‌روز می‌کند. این الگو یک منبع حقیقت می‌سازد. برای textarea و select نیز ویژگی value و handler مشابه‌اند؛ checkbox مقدار checked دارد.

فرم submit را با onSubmit بگیر و رویداد را با preventDefault کنترل کن تا صفحه reload نشود. ورودی را trim و validate کن، سپس پیام خطا یا موفقیت را state کن. برای دسترس‌پذیری، label را به input متصل و پیام را کنار همان فیلد نشان بده.

اگر ورودی‌های زیادی داری، می‌توانی state شیئی داشته باشی یا هر مقدار را جدا نگه داری. در هر دو حالت updater باید مقدار تازه را برگرداند و state نباید مستقیماً mutate شود. اعتبارسنجی مرورگر را حفظ کن؛ کنترل React جایگزین required و type مناسب HTML نیست.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — input کنترل‌شده",
      explanation: "value از state می‌آید و onChange مقدار تازه را ذخیره می‌کند؛ مسیر داده دوطرفه و صریح است.",
      code: `import { useState } from "react";

function NameField() {
  const [name, setName] = useState("");
  return (
    <label>
      نام
      <input value={name} onChange={(event) => setName(event.target.value)} />
      {/* state همان چیزی است که در ورودی دیده می‌شود */}
      <span>{name.length} نویسه</span>
    </label>
  );
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — submit و پیام اعتبارسنجی",
      explanation: "preventDefault از reload جلوگیری می‌کند و پیام خطا یا نتیجه بر اساس مقدار کنترل‌شده انتخاب می‌شود.",
      code: `function EmailForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  function handleSubmit(event) {
    event.preventDefault();
    const cleanEmail = email.trim();
    // ورودی را قبل از نتیجه بررسی می‌کنیم
    setMessage(cleanEmail.includes("@") ? "نشانی ثبت شد" : "نشانی را بررسی کن");
  }
  return <form onSubmit={handleSubmit}><label>ایمیل<input value={email} onChange={(event) => setEmail(event.target.value)} /></label><button type="submit">ثبت</button><p role="status">{message}</p></form>;
}`,
    },
    mistakes: [
      { mistake: "تابع handler را هنگام رندر فراخوانی می‌کنند.", why: "رویداد هنوز رخ نداده، اما تابع اجرا می‌شود و ممکن است باعث حلقه رندر شود.", fix: "مرجع تابع را بده یا برای آرگومان‌ها یک arrow function در JSX بنویس." },
      { mistake: "value به input می‌دهند اما onChange نمی‌نویسند.", why: "ورودی کنترل‌شده می‌شود اما state هیچ‌وقت تغییر نمی‌کند؛ فیلد ظاهراً قفل می‌شود.", fix: "onChange را به setter وصل کن یا اگر ورودی uncontrolled می‌خواهی value را حذف کن." },
      { mistake: "submit فرم را رها می‌کنند تا صفحه reload شود.", why: "state و پیام کاربر پاک می‌شوند و کنترل React از دست می‌رود.", fix: "onSubmit را مدیریت کن و در handler از preventDefault استفاده کن." },
    ],
    keyPoints: ["JSX event handler تابع می‌گیرد و نام رویداد camelCase است.", "ورودی کنترل‌شده value را از state و تغییر را از onChange می‌گیرد.", "برای فرم onSubmit را مدیریت و preventDefault را در صورت نیاز اجرا کن.", "label، type و پیام وضعیت HTML را کنار منطق React حفظ کن."],
    exercises: [
      {
        title: "ورودی نام کنترل‌شده",
        description: "نام را در state نگه دار، ورودی را با value کنترل کن و تعداد نویسه‌ها را زنده نمایش بده.",
        starterCode: `function NameCounter() {
  // state و input کنترل‌شده را اضافه کن
}`,
        expectedHint: "تغییر هر کلید state را به‌روز و تعداد نویسه‌ها را بدون ارسال فرم تغییر دهد.",
        steps: ["state رشته‌ای را با مقدار خالی بساز.", "value و onChange را به state وصل کن و length را در یک عنصر متنی نشان بده."],
        difficulty: "easy",
      },
      {
        title: "فرم ثبت درس",
        description: "فرمی با نام درس و مدت بساز؛ مقدارهای کنترل‌شده باشند، عنوان خالی رد شود و پس از submit معتبر یک کارت به فهرست اضافه شود.",
        starterCode: `function LessonForm() {
  // state فرم، فهرست و پیام را طراحی کن
}`,
        expectedHint: "submit صفحه را reload نکند؛ عنوان trim و معتبر و کارت تازه در فهرست قابل‌مشاهده باشد.",
        steps: ["برای فیلدها و فهرست state تعریف و هر ورودی را به value/onChange وصل کن.", "در submit preventDefault، trim و اعتبارسنجی را انجام بده؛ سپس آیتم تازه را immutable به فهرست بیفزا."],
        difficulty: "challenge",
      },
    ],
    summary: "رویدادهای JSX تابع می‌گیرند و ورودی کنترل‌شده مقدار را از state می‌خواند. با مدیریت submit و اعتبارسنجی، فرم قابل‌پیش‌بینی و دسترس‌پذیر می‌ماند.",
    nextLessonHint: "در درس بعد آرایه‌ها را در JSX رندر می‌کنیم و کلید پایدار برای هر فرزند تعیین می‌کنیم.",
    stuckHints: ["اگر ورودی قفل است، مقدار value و setter در onChange را کنار هم بررسی کن.", "اگر فرم reload می‌شود، مطمئن شو handler به form وصل است و preventDefault فراخوانی می‌شود."],
    relatedLessonSlug: "events-and-forms",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-lists-and-keys",
    title: "رندر فهرست‌ها و کلیدهای پایدار",
    durationMinutes: 18,
    whyItMatters: "داده‌های تکراری در رابط معمولاً فهرست می‌شوند. React برای مقایسه هر رندر به هویت پایدار فرزندان نیاز دارد؛ کلید درست از جابه‌جایی state داخلی و نمایش اشتباه پس از حذف یا مرتب‌سازی جلوگیری می‌کند.",
    prerequisites: "آرایه، object، map/filter و props را بشناس.",
    content: `برای تبدیل آرایه به عنصرهای رابط، معمولاً \`map()\` را در JSX می‌نویسیم. callback باید برای هر عضو یک عنصر React برگرداند. اگر آرایه خالی باشد، map خروجی خالی می‌دهد و می‌توان با شرط پیام مناسب نمایش داد.

هر عضو تکرارشونده باید \`key\` داشته باشد. کلید به React کمک می‌کند فرزندهای قبلی و جدید را بشناسد؛ شناسه پایدار داده مناسب‌تر از index است، چون حذف یا جابه‌جایی ترتیب اندیس‌ها را تغییر می‌دهد.

\`key\` فقط برای reconciliation است و به‌عنوان prop عادی داخل مؤلفه در دسترس نیست. اگر فرزند به شناسه نیاز دارد، آن را جداگانه با prop مثل id بفرست. کلیدها باید در محدوده همان فهرست یکتا باشند، نه در تمام برنامه.

شرط‌گذاری فهرست بهتر است با filter پیش از map یا در مؤلفه کوچک انجام شود. key را روی عنصر ریشه‌ای بگذار که از map برمی‌گردد. هشدار missing key را رفع کن؛ نادیده‌گرفتن آن در فهرست مرتب‌شونده می‌تواند باگ واقعی پنهان کند.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — map با شناسه پایدار",
      explanation: "هر عنصر li کلید id همان داده را دارد؛ عنوان از object همان دوره خوانده می‌شود.",
      code: `function CourseList({ courses }) {
  return (
    <ul>
      {courses.map((course) => (
        // شناسه داده هویت ثابت هر ردیف است
        <li key={course.id}>{course.title}</li>
      ))}
    </ul>
  );
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — فیلتر، رندر و حالت خالی",
      explanation: "ابتدا فهرست پالایش می‌شود؛ شرط بیرونی پیام خالی را به‌جای ul بی‌محتوا نشان می‌دهد.",
      code: `function PublishedCourses({ courses }) {
  // وضعیت خالی را پیش از ساخت فهرست مدیریت می‌کنیم
  const published = courses.filter((course) => course.published);
  if (published.length === 0) return <p>هنوز دوره‌ای منتشر نشده است.</p>;
  return <ul>{published.map((course) => (
    <li key={course.id}>{course.title} — {course.minutes} دقیقه</li>
  ))}</ul>;
}`,
    },
    mistakes: [
      { mistake: "برای همه عضوها یک key ثابت می‌گذارند.", why: "React نمی‌تواند هویت ردیف‌های مختلف را از هم تشخیص دهد.", fix: "از شناسه یکتای هر رکورد در همان فهرست استفاده کن." },
      { mistake: "اندیس آرایه را کلید فهرستی می‌گذارند که حذف یا جابه‌جا می‌شود.", why: "پس از تغییر ترتیب، React state داخلی را ممکن است به ردیف دیگری نسبت دهد.", fix: "شناسه پایدار داده را key کن؛ index را فقط برای فهرست کاملاً ثابت و بدون حذف/مرتب‌سازی در نظر بگیر." },
      { mistake: "key را در بدنه مؤلفه فرزند می‌خوانند.", why: "React key را prop ویژه reconciliation نگه می‌دارد و به فرزند نمی‌فرستد.", fix: "اگر شناسه لازم است، علاوه بر key آن را با prop معمولی مثل id بفرست." },
    ],
    keyPoints: ["map آرایه داده را به عناصر React تبدیل می‌کند.", "هر عضو فهرست به key یکتا و پایدار در محدوده همان فهرست نیاز دارد.", "شناسه داده از index برای فهرست تغییرپذیر مناسب‌تر است.", "key prop معمولی نیست؛ شناسه موردنیاز فرزند را جداگانه بفرست."],
    exercises: [
      {
        title: "فهرست فصل‌ها",
        description: "آرایه فصل‌ها را به li تبدیل کن و برای هر مورد از شناسه پایدار همان فصل به‌عنوان key استفاده کن.",
        starterCode: `function ChapterList({ chapters }) {
  return (
    <ul>
      {/* آرایه را با map رندر کن */}
    </ul>
  );
}`,
        expectedHint: "هر li عنوان فصل و key برگرفته از id داشته باشد.",
        steps: ["روی chapters از map استفاده کن و برای هر عضو یک li برگردان.", "key را روی li قرار بده و id را از داده فصل بخوان، نه از جایگاه آرایه."],
        difficulty: "easy",
      },
      {
        title: "فهرست تمرین‌های فیلترشونده",
        description: "فقط تمرین‌های تکمیل‌نشده را رندر کن، برای هرکدام کلید پایدار بگذار و وقتی فهرست خالی است پیام روشن نمایش بده.",
        starterCode: `function OpenExercises({ exercises }) {
  // فیلتر و حالت خالی را پیاده کن
}`,
        expectedHint: "فهرست فقط وضعیت باز را نشان دهد و حالت خالی جای محتوای فهرست را بگیرد.",
        steps: ["داده‌ها را براساس completed فیلتر کن.", "پیش از map حالت طول صفر را بررسی کن و در map از شناسه تمرین برای key استفاده کن."],
        difficulty: "challenge",
      },
    ],
    summary: "map داده را به JSX تبدیل می‌کند و key پایدار هویت فرزند را برای React نگه می‌دارد. filter، کلید داده‌ای و حالت خالی الگوی معمول رندر فهرست‌اند.",
    nextLessonHint: "در درس بعد useEffect را برای همگام‌سازی با بیرون React و پاک‌سازی اثرها می‌آموزیم.",
    stuckHints: ["missing key را با گذاشتن key روی عنصر برگشتی از map رفع کن.", "اگر بعد از حذف فهرست state ردیف‌ها جابه‌جا می‌شود، index را با شناسه پایدار عوض کن."],
    relatedLessonSlug: "array-methods-map-filter",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-useeffect-lifecycle",
    title: "useEffect و چرخه همگام‌سازی",
    durationMinutes: 21,
    whyItMatters: "بعضی کارها مثل به‌روزرسانی عنوان تب، timer یا ثبت listener بیرون از محاسبه JSX انجام می‌شوند. useEffect این همگام‌سازی را به طول عمر مؤلفه متصل می‌کند؛ dependency و cleanup درست مانع کار تکراری و نشت listener می‌شوند.",
    prerequisites: "State، تابع و آرایه dependency را بشناس؛ useEffect برای هر محاسبه ساده جایگزین لازم نیست.",
    content: `Effect برای همگام‌سازی مؤلفه با سیستم بیرونی است، مانند DOM مرورگر، timer، اشتراک رویداد یا شبکه. پس از commit رندر اجرا می‌شود. اگر مقدار dependency عوض شود، effect قبلی cleanup می‌شود و effect تازه اجرا خواهد شد.

آرایه dependency باید همه مقدارهای reactive را که effect می‌خواند دربرگیرد. آرایه خالی یعنی effect پس از mount اجرا شود و هنگام unmount پاک‌سازی شود؛ حذف آرایه به معنی اجرا پس از هر رندر است. وابستگی را حذف نکن تا از هشدار عبور کنی؛ منطق را طوری بازنویسی کن که وابستگی‌ها درست و قابل‌فهم باشند.

تابع cleanup در بازگشت effect تعریف می‌شود. برای timer، clearTimeout/clearInterval و برای listener، removeEventListener انجام بده. cleanup پیش از اجرای مجدد و هنگام unmount اجرا می‌شود. در محیط توسعه Strict Mode ممکن است چرخه اضافه برای پیدا کردن side effect ناامن دیده شود؛ effect باید idempotent یا پاک‌سازی‌شده باشد.

اگر می‌توانی مقدار را از props/state در همان رندر محاسبه کنی، state و effect اضافه نساز؛ این کار رندرهای اضافی و حالت‌های ناسازگار می‌آورد. useEffect ابزار هر محاسبه نیست، بلکه مرز اتصال به دنیای بیرون React است.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — همگام‌سازی عنوان تب",
      explanation: "title بیرونی مرورگر با count همگام می‌شود و count در dependency باعث اجرای دوباره effect است.",
      code: `import { useEffect, useState } from "react";

function LessonCounter() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    // عنوان مرورگر را با state هماهنگ می‌کنیم
    document.title = ` + "`درس‌های کامل‌شده: ${count}`" + `;
  }, [count]);
  return <button onClick={() => setCount((value) => value + 1)}>{count}</button>;
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — listener با cleanup",
      explanation: "listener فقط در mount نصب می‌شود و cleanup پیش از خروج مؤلفه همان تابع را حذف می‌کند.",
      code: `import { useEffect } from "react";

function OnlineStatus() {
  useEffect(() => {
    const handleOnline = () => console.log("اتصال برقرار شد");
    window.addEventListener("online", handleOnline);
    // هنگام خروج، listener را حذف می‌کنیم
    return () => window.removeEventListener("online", handleOnline);
  }, []);
  return <p>وضعیت شبکه در کنسول ثبت می‌شود.</p>;
}`,
    },
    mistakes: [
      { mistake: "dependency را حذف می‌کنند تا effect دوباره اجرا نشود.", why: "effect مقدارهای کهنه را می‌بیند و با state تازه همگام نمی‌ماند.", fix: "همه مقدارهای reactive را در dependency بگذار و منطق را به اثرهای کوچک‌تر تقسیم کن." },
      { mistake: "listener یا timer را بدون cleanup رها می‌کنند.", why: "پس از رندر مجدد یا unmount، callback قدیمی همچنان اجرا می‌شود.", fix: "در تابع بازگشتی effect همان listener/timer را پاک کن." },
      { mistake: "از effect برای محاسبه داده‌ای که از props معلوم است استفاده می‌کنند.", why: "state اضافه و رندرهای اضافی ایجاد می‌شود و دو نسخه داده ممکن است ناسازگار شوند.", fix: "مقدار مشتق‌شده را در زمان رندر محاسبه کن؛ effect را برای همگام‌سازی بیرونی نگه دار." },
    ],
    keyPoints: ["useEffect برای همگام‌سازی با سیستم بیرونی پس از commit است.", "dependency باید مقدارهای reactive استفاده‌شده را شامل شود.", "cleanup پیش از اجرای مجدد و هنگام unmount انجام می‌شود.", "مقدار مشتق‌شده از props/state معمولاً به effect و state دوم نیاز ندارد."],
    exercises: [
      {
        title: "عنوان تب براساس مسیر",
        description: "با useEffect عنوان سند را از prop courseTitle همگام کن؛ هر تغییر نام دوره باید عنوان تازه را نشان دهد.",
        starterCode: `function CourseTitle({ courseTitle }) {
  // effect عنوان document را همگام کند
  return <h1>{courseTitle}</h1>;
}`,
        expectedHint: "effect مقدار courseTitle را می‌خواند و همان مقدار در dependency list است.",
        steps: ["useEffect را اضافه کن و document.title را داخل callback تغییر بده.", "courseTitle را در آرایه dependency قرار بده تا تغییر prop عنوان را به‌روز کند."],
        difficulty: "easy",
      },
      {
        title: "شنونده اندازه پنجره با cleanup",
        description: "در mount به resize گوش بده، اندازه viewport را در state نگه دار و هنگام unmount listener را حذف کن.",
        starterCode: `function WindowWidth() {
  // state، handler و effect را تعریف کن
  return <p>عرض پنجره: {/* مقدار state */}</p>;
}`,
        expectedHint: "یک listener ثبت شود، مقدار تازه state را به‌روز کند و cleanup همان handler را حذف کند.",
        steps: ["تابع handler را در effect تعریف و مقدار window.innerWidth را به state بده.", "handler را با addEventListener ثبت و در تابع cleanup با همان reference حذف کن."],
        difficulty: "challenge",
      },
    ],
    summary: "useEffect اتصال به سیستم بیرونی را با dependencyها و cleanup مدیریت می‌کند. مقدارهای مشتق‌شده را در رندر حساب کن و منابعی مثل listener را آزاد کن.",
    nextLessonHint: "در درس بعد دریافت داده ناهمگام را با حالت loading و error در رابط React سازمان می‌دهیم.",
    stuckHints: ["فهرست dependency را با تمام مقدارهای استفاده‌شده در effect مقایسه کن.", "اگر callback چندبار اجرا می‌شود، اثر Strict Mode، dependencyها و cleanup را بررسی کن."],
    relatedLessonSlug: "promises-and-async-await",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-data-loading-and-errors",
    title: "دریافت داده و وضعیت‌های بارگذاری",
    durationMinutes: 22,
    whyItMatters: "داده شبکه ممکن است دیر برسد، خالی باشد یا درخواستش شکست بخورد. رابطی که فقط حالت موفق را طراحی می‌کند در شرایط واقعی مبهم است؛ مدل‌کردن loading و error باعث می‌شود کاربر بداند چه اتفاقی افتاده و چه کاری می‌تواند بکند.",
    prerequisites: "Promise و async/await در JavaScript و useEffect و state در React را بلد باش.",
    content: `درخواست شبکه را می‌توان در effect یا در ابزار data-fetching پروژه انجام داد. برای آموزش پایه، stateهای جداگانه \`status\` و \`data\` کافی‌اند: شروع درخواست loading، پاسخ موفق success، و خطا error. UI برای هر وضعیت باید خروجی مشخص داشته باشد.

\`fetch()\` Promise برمی‌گرداند، اما پاسخ HTTP مانند 404 به‌خودی خود Promise را reject نمی‌کند. پس از await باید \`response.ok\` را بررسی کنی و در صورت ناموفق بودن خطا بسازی. سپس body JSON را await کن؛ خطای شبکه و خطای parse را نیز در catch مدیریت کن.

در effect، ممکن است مؤلفه پیش از پاسخ unmount شود یا ورودی جست‌وجو تغییر کند. از AbortController یا الگوی لغو مناسب استفاده کن تا پاسخ کهنه state تازه را بازنویسی نکند. برای برنامه بزرگ‌تر، کتابخانه‌های data-fetching cache و retry را مدیریت می‌کنند.

محتوای این درس نمایشی است و در Lab فعلی درخواست React اجرا نمی‌شود. مثال‌ها ساختار کد را نشان می‌دهند؛ برای اجرا به پروژه React، build tool و endpoint واقعی نیاز است. هیچ endpoint بیرونی را به‌عنوان خروجی تضمین‌شده فرض نکن.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — UI بر اساس وضعیت",
      explanation: "سه شاخه رابط را از یک status می‌سازند تا حالت بارگذاری، خطا و موفقیت مخلوط نشوند.",
      code: `function CourseResult({ status, course }) {
  if (status === "loading") return <p>در حال دریافت دوره…</p>;
  if (status === "error") return <p role="alert">دریافت دوره ناموفق بود.</p>;
  if (!course) return <p>دوره‌ای پیدا نشد.</p>;
  // حالت موفق، داده واقعی را نمایش می‌دهد
  return <h2>{course.title}</h2>;
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — کنترل پاسخ HTTP",
      explanation: "fetch باید response.ok را بررسی کند؛ خطای HTTP را خود fetch به‌طور خودکار reject نمی‌کند.",
      code: `async function requestCourses() {
  const response = await fetch("/api/courses");
  // پاسخ 404/500 را صریحاً به خطا تبدیل می‌کنیم
  if (!response.ok) throw new Error("درخواست دوره‌ها ناموفق بود");
  return response.json();
}`,
    },
    mistakes: [
      { mistake: "فقط Promise rejectشده را خطا می‌دانند.", why: "fetch برای پاسخ HTTP مانند 404 همچنان resolve می‌شود.", fix: "بعد از پاسخ response.ok را بررسی و برای وضعیت ناموفق خطای روشن ایجاد کن." },
      { mistake: "پاسخ شبکه را بدون حالت loading نمایش می‌دهند.", why: "کاربر فاصله انتظار را با صفحه خالی یا رابط خراب اشتباه می‌گیرد.", fix: "برای شروع درخواست، پاسخ موفق، فهرست خالی و شکست UI جدا طراحی کن." },
      { mistake: "پاسخ دیررس را بدون کنترل به state می‌نویسند.", why: "اگر ورودی تغییر کرده باشد داده قدیمی می‌تواند نتیجه تازه را بازنویسی کند.", fix: "با AbortController یا نشانگر لغو effect قدیمی را متوقف کن." },
    ],
    keyPoints: ["درخواست ناهمگام به حالت loading، success و error نیاز دارد.", "fetch فقط خطای شبکه را reject می‌کند؛ response.ok را خودت بررسی کن.", "JSON خواندن نیز عملیاتی ناهمگام و مستعد خطاست.", "درخواست کهنه را هنگام تغییر ورودی یا unmount لغو کن."],
    exercises: [
      {
        title: "حالت‌های فهرست دوره",
        description: "مؤلفه‌ای بنویس که هنگام loading پیام انتظار، هنگام error پیام نقش alert، در فهرست خالی پیام مناسب و در غیر این صورت فهرست دوره‌ها را نشان دهد.",
        starterCode: `function CourseState({ status, courses }) {
  // چهار حالت رابط را مشخص کن
}`,
        expectedHint: "حالت‌ها بدون نمایش هم‌زمان یا افتادن به صفحه خالی از هم تفکیک شوند.",
        steps: ["loading و error را پیش از رندر فهرست بررسی کن.", "پس از موفقیت طول صفر را از داده موجود جدا کن و map را برای فهرست بساز."],
        difficulty: "easy",
      },
      {
        title: "هوک دریافت پروفایل با لغو",
        description: "در useEffect پروفایل را از endpoint بگیر، وضعیت loading/error/data را مدیریت کن و در cleanup درخواست قبلی را با AbortController لغو کن.",
        starterCode: `function useProfile(userId) {
  // state و useEffect را تعریف کن
  // درخواست را با signal قابل لغو بساز
  return { status: "loading", data: null };
}`,
        expectedHint: "پاسخ HTTP ناموفق بررسی و درخواست قدیمی در cleanup لغو شود؛ داده فقط برای userId جاری ثبت شود.",
        steps: ["برای effect یک AbortController تازه بساز و signal را به fetch بده.", "response.ok، JSON و catch را مدیریت کن؛ در cleanup abort فراخوانی و خطای لغو را از خطای واقعی جدا کن."],
        difficulty: "challenge",
      },
    ],
    summary: "داده شبکه باید وضعیت انتظار، موفقیت، خطا و خالی را در UI منعکس کند. response.ok را بسنج و درخواست کهنه را هنگام تغییر ورودی لغو کن.",
    nextLessonHint: "در درس پایانی مفاهیم دوره را در معماری یک برنامه کوچک ترکیب می‌کنیم و مسیر ادامه یادگیری را مشخص می‌کنیم.",
    stuckHints: ["اگر 404 وارد catch نمی‌شود، بررسی response.ok را اضافه کن.", "اگر داده قدیمی نمایش داده می‌شود، لغو درخواست را در cleanup effect بررسی کن."],
    relatedLessonSlug: "promises-and-async-await",
    relatedCourseSlug: "js-intro",
  },
  {
    slug: "react-project-architecture",
    title: "ساختار برنامه و پروژه پایانی React",
    durationMinutes: 24,
    whyItMatters: "وقتی مؤلفه‌ها زیاد می‌شوند، محل state، تکرار منطق و مرز مسئولیت‌ها بر سرعت تغییر اثر می‌گذارد. معماری ساده و قابل‌فهم کمک می‌کند پروژه را توسعه دهی بی‌آنکه برای هر نیاز یک مؤلفه عظیم بسازی.",
    prerequisites: "Props، state، فرم، فهرست و effect را مرور کن؛ پروژه پایانی این مفاهیم را با هم ترکیب می‌کند.",
    content: `ساختار فایل را با مسئولیت‌های واقعی شکل بده، نه با پوشه‌های تو‌در‌توی زودهنگام. یک صفحه می‌تواند مؤلفه‌های کوچکی مثل Form، List و Item داشته باشد؛ اگر بخشی مستقلاً قابل‌فهم و بازاستفاده است، جداکردنش سود دارد.

State را در نزدیک‌ترین والد مشترک نگه دار. داده مشتق‌شده مثل فهرست فیلترشده را از state اصلی محاسبه کن؛ آن را دوباره state نکن مگر دلیل مشخصی برای snapshot مستقل داشته باشی. Hook سفارشی برای منطق stateful تکراری مفید است و نامش باید با use آغاز شود.

پروژه پایانی «مدیریت مسیر یادگیری» است: کاربر درس اضافه می‌کند، وضعیت مطالعه را تغییر می‌دهد، فهرست را براساس وضعیت فیلتر می‌کند و شمار خلاصه را می‌بیند. داده اولیه می‌تواند محلی باشد؛ ذخیره‌سازی شبکه‌ای خارج از هدف این دوره است.

پیش از ریزه‌کاری ظاهری، معیارهای رفتاری را فهرست کن: فرم معتبر، شناسه پایدار، update immutable، حالت خالی و labelهای قابل‌دسترسی. بعد هر مؤلفه را با داده نمونه بررسی کن و منطق تکراری را فقط وقتی به hook تبدیل کن که واقعاً دو مصرف‌کننده دارد.`,
    codeExample: {
      language: "jsx",
      caption: "مثال ساده — محاسبه داده مشتق‌شده",
      explanation: "فهرست باز از state اصلی محاسبه می‌شود و به‌عنوان state دوم ذخیره نمی‌شود.",
      code: `function StudyDashboard({ lessons }) {
  const openLessons = lessons.filter((lesson) => !lesson.done);
  return (
    <section>
      {/* خلاصه و فهرست از یک منبع داده ساخته می‌شوند */}
      <p>{openLessons.length} درس باقی مانده</p>
      <LessonList lessons={openLessons} />
    </section>
  );
}`,
    },
    secondCodeExample: {
      language: "jsx",
      caption: "مثال دوم — hook کوچک برای state فهرست",
      explanation: "hook سفارشی مالکیت رفتار state را از UI جدا می‌کند و با نام use آغاز می‌شود.",
      code: `import { useState } from "react";

function useLessons(initialLessons) {
  const [lessons, setLessons] = useState(initialLessons);
  const markDone = (id) => {
    // آرایه تازه ساخته می‌شود؛ عضوهای دیگر حفظ می‌شوند
    setLessons((current) => current.map((lesson) =>
      lesson.id === id ? { ...lesson, done: true } : lesson
    ));
  };
  return { lessons, markDone };
}`,
    },
    mistakes: [
      { mistake: "برای هر بخش یک مؤلفه یا hook می‌سازند، حتی اگر مرز مسئولیت روشن نباشد.", why: "ساختار پراکنده فهم جریان داده را سخت می‌کند و abstraction بی‌مصرف نگهداری می‌خواهد.", fix: "مسئولیت مستقل یا استفاده واقعی را معیار جداکردن مؤلفه قرار بده." },
      { mistake: "داده مشتق‌شده را هم‌زمان در دو state نگه می‌دارند.", why: "پس از تغییر داده اصلی، نسخه فیلترشده ممکن است از آن عقب بماند.", fix: "فهرست و آمار مشتق را از state اصلی در زمان رندر محاسبه کن." },
      { mistake: "برای ردیف فهرست شناسه پایدار ندارند.", why: "حذف/مرتب‌سازی باعث تطبیق نادرست فرزندهای React می‌شود.", fix: "هنگام ساخت داده شناسه یکتا تعیین کن و آن را به‌عنوان key استفاده کن." },
    ],
    keyPoints: ["ساختار فایل را بر اساس مسئولیت واقعی، نه abstraction زودهنگام بساز.", "State را در مالک مشترک نگه دار و به فرزندان با props بده.", "داده مشتق‌شده را از state اصلی محاسبه کن تا دو منبع حقیقت نسازی.", "Hook سفارشی منطق stateful تکراری را با نام use جدا می‌کند."],
    exercises: [
      {
        title: "کارت خلاصه مطالعه",
        description: "از آرایه درس‌ها تعداد کل، انجام‌شده و باقی‌مانده را محاسبه کن و در مؤلفه Summary نمایش بده؛ state تازه برای شمارها نساز.",
        starterCode: `function Summary({ lessons }) {
  // مقدارهای مشتق‌شده را محاسبه کن
}`,
        expectedHint: "سه مقدار از lessons محاسبه شوند و با تغییر props در رندر بعد تازه باشند.",
        steps: ["آرایه را با filter برای درس‌های انجام‌شده پیمایش کن.", "کل را از length بگیر، باقی‌مانده را محاسبه و هر سه مقدار را در JSX نمایش بده."],
        difficulty: "easy",
      },
      {
        title: "پروژه مسیر یادگیری",
        description: "برنامه‌ای بساز که درس را با فرم اضافه کند، تکمیل/بازگشت وضعیت دهد، براساس وضعیت فیلتر کند و خلاصه تعدادها نشان دهد؛ شناسه پایدار و پیام حالت خالی لازم است.",
        starterCode: `function LearningPath() {
  // state فهرست و فیلتر را تعریف کن
  // فرم، فهرست و خلاصه را به مؤلفه‌های کوچک تقسیم کن
}`,
        expectedHint: "ورودی معتبر اضافه شود، updateها immutable باشند و فهرست فیلترشده از state اصلی محاسبه شود.",
        steps: ["داده را به‌شکل آرایه‌ای از شیءهای دارای id نگه دار و افزودن/تغییر را با ساخت مقدار تازه انجام بده.", "فیلتر و خلاصه را از همان state حساب کن؛ سپس فرم، فهرست، حالت خالی و رفتار صفحه‌کلید را آزمایش کن."],
        difficulty: "challenge",
      },
    ],
    summary: "برنامه React با مرز مؤلفه‌های روشن، state در مالک مناسب و داده مشتق‌شده بدون state اضافه قابل‌نگهداری می‌ماند. پروژه مسیر یادگیری، الگوهای دوره را در رابط کامل کنار هم می‌آورد.",
    nextLessonHint: "پس از این دوره می‌توانی React را با TypeScript دقیق‌تر کنی و سپس از Git برای نسخه‌بندی پروژه استفاده کنی.",
    stuckHints: ["جریان داده را از state مالک تا props فرزند روی کاغذ دنبال کن.", "اگر دو مقدار با هم ناسازگارند، یکی را منبع حقیقت قرار بده و دیگری را مشتق کن."],
    relatedLessonSlug: "react-state-usestate",
  },
]);
