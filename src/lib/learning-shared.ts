// Shared, client-safe pieces of the learning feature: vocab, the fixed
// placement-question set and the curated path registry. NO server-only
// imports allowed here — the onboarding wizard (a client component) and the
// server services both import from this module.

/* ------------------------------ levels ------------------------------ */

export const LEARNING_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type LearningLevel = (typeof LEARNING_LEVELS)[number];

export const SELF_LEVELS = ["unknown", ...LEARNING_LEVELS] as const;
export type SelfLevel = (typeof SELF_LEVELS)[number];

export const LEVEL_LABEL: Record<LearningLevel, string> = {
  beginner: "مبتدی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

/* --------------------------- goals / interests --------------------------- */

export const GOAL_OPTIONS = [
  { key: "career_switch", label: "تغییر مسیر شغلی به توسعه نرم‌افزار" },
  { key: "job_ready", label: "آمادگی برای استخدام / مصاحبه فنی" },
  { key: "skill_up", label: "تقویت مهارت‌های فنیِ شغل فعلی" },
  { key: "academic", label: "یادگیری آکادمیک و دانشگاهی" },
  { key: "freelance", label: "فریلنسینگ و پروژه‌های مستقل" },
  { key: "hobby", label: "یادگیری برای علاقه و سرگرمی" },
] as const;

export const INTEREST_OPTIONS = [
  { key: "frontend", label: "فرانت‌اند (HTML/CSS/React)" },
  { key: "backend", label: "بک‌اند و Node.js" },
  { key: "python", label: "پایتون" },
  { key: "algorithms", label: "الگوریتم و حل مسئله" },
  { key: "databases", label: "پایگاه داده و SQL" },
  { key: "git", label: "Git و گردش‌کار تیمی" },
] as const;

const GOAL_KEY_SET: ReadonlySet<string> = new Set(GOAL_OPTIONS.map((g) => g.key));
const INTEREST_KEY_SET: ReadonlySet<string> = new Set(INTEREST_OPTIONS.map((i) => i.key));
const LEVEL_KEY_SET: ReadonlySet<string> = new Set(LEARNING_LEVELS);
const SELF_LEVEL_KEY_SET: ReadonlySet<string> = new Set(SELF_LEVELS);

export function isGoalKey(value: string): boolean {
  return GOAL_KEY_SET.has(value);
}
export function isInterestKey(value: string): boolean {
  return INTEREST_KEY_SET.has(value);
}
export function isLearningLevel(value: string): value is LearningLevel {
  return LEVEL_KEY_SET.has(value);
}
export function isSelfLevel(value: string): value is SelfLevel {
  return SELF_LEVEL_KEY_SET.has(value);
}

/* --------------------- placement check (fixed) --------------------- */

export interface PlacementQuestion {
  id: string;
  topic: "html" | "css" | "js";
  prompt: string;
  options: [string, string, string, string];
  answerIndex: 0 | 1 | 2 | 3;
}

/** ۱۲ سؤال چهارگزینه‌ای؛ ترتیب و پاسخ‌ها ثابت‌اند و هرگز بر اساس کاربر تغییر نمی‌کنند. */
export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  { id: "html-1", topic: "html", prompt: "برای ساخت عنوان اصلی صفحه از کدام عنصر استفاده می‌شود؟", options: ["<header>", "<h1>", "<title>", "<p>"], answerIndex: 1 },
  { id: "html-2", topic: "html", prompt: "کدام تگ یک تصویر با متن جایگزین می‌سازد؟", options: ["<image alt=\"x\">", "<img src=\"x\" alt=\"توضیح\">", "<picture text=\"x\">", "<photo src=\"x\">"], answerIndex: 1 },
  { id: "html-3", topic: "html", prompt: "لینک خارجی به صفحه‌ی دیگر با کدام تگ ساخته می‌شود؟", options: ["<link href>", "<a href>", "<url>", "<nav to>"], answerIndex: 1 },
  { id: "html-4", topic: "html", prompt: "کدام ساختار سند <em>معنایی</em> (semantic) است؟", options: ["<div> و <span>", "<table> برای چیدمان", "<main> و <article>", "<font> و <center>"], answerIndex: 2 },
  { id: "css-1", topic: "css", prompt: "کدام خاصیت، رنگ متن را تغییر می‌دهد؟", options: ["background-color", "font-color", "color", "text-style"], answerIndex: 2 },
  { id: "css-2", topic: "css", prompt: "برای چیدمان تک‌بعدی (یک ردیف یا یک ستون) کدام ابزار CSS بهتر است؟", options: ["float", "Flexbox", "position: absolute", "table"], answerIndex: 1 },
  { id: "css-3", topic: "css", prompt: "«box-sizing: border-box» چه اثری دارد؟", options: ["حاشیه‌ها حذف می‌شوند", "padding و border داخل عرض/ارتفاع حساب می‌شوند", "اندازه‌ها به em تبدیل می‌شوند", "عنصر مخفی می‌شود"], answerIndex: 1 },
  { id: "css-4", topic: "css", prompt: "Media Query برای چه کاری استفاده می‌شود؟", options: ["انیمیشن‌سازی", "استایل‌دهی بر اساس اندازه‌ی صفحه", "انتخاب المان والد", "تعریف متغیر"], answerIndex: 1 },
  { id: "js-1", topic: "js", prompt: "خروجی «typeof []» چیست؟", options: ["\"array\"", "\"object\"", "\"list\"", "\"undefined\""], answerIndex: 1 },
  { id: "js-2", topic: "js", prompt: "کدام گزینه یک تابع پیکانی (arrow) تعریف می‌کند؟", options: ["function => x", "const f = (x) => x * 2", "fn x => x * 2", "arrow(x) {}"], answerIndex: 1 },
  { id: "js-3", topic: "js", prompt: "«===» با «==» چه تفاوتی دارد؟", options: ["هیچ تفاوتی ندارد", "=== هم نوع و هم مقدار را مقایسه می‌کند", "=== فقط برای رشته‌هاست", "=== سریع‌تر است اما برابر است"], answerIndex: 1 },
  { id: "js-4", topic: "js", prompt: "Promise چه مشکلی را حل می‌کند؟", options: ["تعریف کلاس‌ها", "مدیریت عملیات ناهمگام", "حلقه‌های سریع‌تر", "مدیریت حافظه"], answerIndex: 1 },
];

/** Deterministic exact-match scoring; bands: ≤4 beginner, ≤8 intermediate, else advanced. */
export function scorePlacementAnswers(answers: Record<string, number>): { correct: number; total: number; level: LearningLevel } {
  const total = PLACEMENT_QUESTIONS.length;
  let correct = 0;
  for (const question of PLACEMENT_QUESTIONS) {
    const picked = answers[question.id];
    if (typeof picked === "number" && picked === question.answerIndex) correct += 1;
  }
  const level: LearningLevel = correct <= 4 ? "beginner" : correct <= 8 ? "intermediate" : "advanced";
  return { correct, total, level };
}

/* --------------------- curated learning paths --------------------- */

export interface LearningPathDefinition {
  slug: string;
  title: string;
  summary: string;
  outcome: string;
  courseSlugs: string[];
}

export const LEARNING_PATHS: LearningPathDefinition[] = [
  {
    slug: "frontend",
    title: "مسیر فرانت‌اند",
    summary: "از اولین تگ HTML تا ساخت رابط‌های تعاملی با React — با TypeScript در میانه‌ی راه.",
    outcome: "ساخت و استقرار رابط‌های واکنش‌گرا با React و TypeScript",
    courseSlugs: ["html-basics", "css-fundamentals", "js-intro", "typescript", "react"],
  },
  {
    slug: "fullstack",
    title: "مسیر فول‌استک جاوااسکریپت",
    summary: "همان زنجیره‌ی فرانت‌اند به‌علاوه‌ی سمت‌سرور با Node.js و SQL برای کار با داده.",
    outcome: "توسعه‌ی اپلیکیشن فول‌استک: React → Node.js → PostgreSQL",
    courseSlugs: ["html-basics", "css-fundamentals", "js-intro", "typescript", "react", "nodejs", "sql"],
  },
  {
    slug: "js-core",
    title: "مسیر جاوااسکریپت و حل مسئله",
    summary: "تمرکز عمیق روی خودِ زبان و تفکر الگوریتمی — مناسب برای قبولی در مصاحبه و پروژه‌های واقعی.",
    outcome: "تسلط عملی بر JavaScript/TypeScript و الگوریتم‌های پایه",
    courseSlugs: ["html-basics", "css-fundamentals", "js-intro", "typescript", "algorithms"],
  },
  {
    slug: "python-data",
    title: "مسیر پایتون و داده",
    summary: "پایتون از صفر تا کار واقعی با داده، به‌همراه SQL برای پرس‌وجوی پایگاه‌های داده.",
    outcome: "نوشتن اسکریپت‌های پایتون و پرس‌وجوهای SQL برای کار با داده",
    courseSlugs: ["python", "sql"],
  },
];

export const LEARNING_PATH_KEYS: ReadonlySet<string> = new Set(LEARNING_PATHS.map((p) => p.slug));

export function getLearningPath(slug: string): LearningPathDefinition | null {
  return LEARNING_PATHS.find((path) => path.slug === slug) ?? null;
}

export function isLearningPathKey(value: string): boolean {
  return LEARNING_PATH_KEYS.has(value);
}
