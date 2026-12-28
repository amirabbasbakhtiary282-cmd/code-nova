// Nova Path — explainable learning-path recommendations.
//
// Deterministic and fully server-validated: the recommendation is derived only
// from real progress + the curated path registry, never from a model guessing.
// Every output carries a human-readable `reason` so the learner (and an admin)
// can audit *why* a lesson/course/project was suggested.
import { overlapScore, tokenize } from "@/server/ai/util";

export interface PathCourseRef {
  slug: string;
  title: string;
  level: string;
}

export interface PathInput {
  /** Courses the learner has fully completed (all lessons done). */
  completedCourseSlugs?: string[];
  /** A course the learner started but not finished. */
  inProgressCourseSlug?: string | null;
  /** Lesson status per course: slug -> { slug, status }[] in order. */
  lessonsByCourse?: Record<string, Array<{ slug: string; status: "in_progress" | "completed" }>>;
  /** Curated learning paths (code registry). */
  paths?: Array<{ slug: string; title: string; courseSlugs: string[] }>;
  /** Confirmed level + chosen active path from the learning profile. */
  profile?: { confirmedLevel?: string; activePath?: string | null };
  allCourses?: PathCourseRef[];
}

export interface PathRecommendation {
  recommendation: string;
  reason: string;
  nextCourseSlug?: string;
  nextLessonSlug?: string;
}

const LEVEL_ORDER = ["beginner", "intermediate", "advanced"];

export function recommendNext(input: PathInput): PathRecommendation {
  const lessonsByCourse = input.lessonsByCourse ?? {};
  const completed = new Set(input.completedCourseSlugs ?? []);

  // 1) Continue an in-progress course at its first incomplete lesson.
  if (input.inProgressCourseSlug && lessonsByCourse[input.inProgressCourseSlug]) {
    const lessons = lessonsByCourse[input.inProgressCourseSlug];
    const next = lessons.find((l) => l.status !== "completed");
    if (next) {
      return {
        recommendation: `ادامهٔ دورهٔ «${input.inProgressCourseSlug}» و شروع درس «${next.slug}».`,
        reason: "شما این دوره را شروع کرده‌اید؛ ادامهٔ آن سازگارتر از شروع دورهٔ جدید است.",
        nextCourseSlug: input.inProgressCourseSlug,
        nextLessonSlug: next.slug,
      };
    }
  }

  // 2) Follow the active path (or any path) to the first uncompleted course.
  const activePath =
    input.paths?.find((p) => p.slug === input.profile?.activePath) ?? input.paths?.[0];
  if (activePath) {
    const nextCourse = activePath.courseSlugs.find((slug) => !completed.has(slug));
    if (nextCourse) {
      const lessons = lessonsByCourse[nextCourse];
      const nextLesson = lessons?.find((l) => l.status !== "completed");
      return {
        recommendation: `طبق مسیر «${activePath.title}»، دورهٔ «${nextCourse}» را شروع کن${nextLesson ? ` و با درس «${nextLesson.slug}» آغاز کن` : ""}.`,
        reason: "این دوره بعدی در مسیر انتخابی شماست و پیش‌نیازهای لازم را پوشش می‌دهد.",
        nextCourseSlug: nextCourse,
        nextLessonSlug: nextLesson?.slug,
      };
    }
  }

  // 3) Otherwise suggest the next course by level from the catalog.
  const level = input.profile?.confirmedLevel ?? "beginner";
  const pool = (input.allCourses ?? []).filter((c) => !completed.has(c.slug));
  if (pool.length) {
    const sameLevel = pool.find((c) => c.level === level);
    const target = sameLevel ?? pool.find((c) => LEVEL_ORDER.indexOf(c.level) >= LEVEL_ORDER.indexOf(level)) ?? pool[0];
    return {
      recommendation: `دورهٔ «${target.title}» را شروع کن.`,
      reason: "بر اساس سطح ثبت‌شدهٔ شما و دوره‌های باقی‌مانده انتخاب شده است.",
      nextCourseSlug: target.slug,
    };
  }

  return {
    recommendation: "تبریک! تمام دوره‌های موجود را تکمیل کرده‌ای. برای تمرین، یک پروژهٔ نهایی انتخاب کن.",
    reason: "هیچ دورهٔ تکمیل‌نشده‌ای باقی نمانده است.",
  };
}

const PROJECT_IDEAS: Array<{ match: string; title: string; description: string; skills: string[] }> = [
  { match: "js-intro", title: "ماشین‌حساب تعاملی", description: "ماشین‌حسابی با DOM و مدیریت رویدادها.", skills: ["dom", "function"] },
  { match: "python", title: "تحلیل‌گر لاگ", description: "خوانش فایل متنی و استخراج آمار با پایتون.", skills: ["python-indent", "array"] },
  { match: "sql", title: "داشبورد گزارش فروش", description: "کوئری‌های JOIN برای گزارش‌گیری.", skills: ["sql-join"] },
  { match: "html", title: "نمونه فروشگاه", description: "صفحهٔ محصول با HTML/CSS.", skills: ["dom"] },
];

export function recommendProject(completedCourseSlugs: string[] = []): string {
  const hit = PROJECT_IDEAS.find((p) => completedCourseSlugs.some((c) => overlapScore(tokenize(c), tokenize(p.match)) > 0.3));
  if (hit) return `پیشنهاد پروژه: «${hit.title}» — ${hit.description} (مهارت‌های تمرینی: ${hit.skills.join("، ")})`;
  return "پیشنهاد پروژه: یک برنامهٔ کوچک بنویس که ترکیبی از مهارت‌های آموخته‌شده باشد (مثلاً ابزاری وب با فرم و نمایش نتایهٔ).";
}

export function detectWeakTopics(
  quizAttempts: Array<{ courseSlug: string; lessonSlug?: string; passed: boolean }> = [],
  incompleteLessons: Array<{ courseSlug: string; lessonSlug: string }> = [],
): string[] {
  const weak = new Map<string, number>();
  for (const a of quizAttempts) {
    if (!a.passed) {
      const key = a.lessonSlug ? `${a.courseSlug}:${a.lessonSlug}` : a.courseSlug;
      weak.set(key, (weak.get(key) ?? 0) + 1);
    }
  }
  for (const l of incompleteLessons) {
    weak.set(`${l.courseSlug}:${l.lessonSlug}`, (weak.get(`${l.courseSlug}:${l.lessonSlug}`) ?? 0) + 1);
  }
  return [...weak.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

export function runPathEngine(action: string, message: string, input?: PathInput): { text: string; structured?: unknown } {
  switch (action) {
    case "next": {
      const r = recommendNext(input ?? {});
      return { text: `${r.recommendation}\nعلت: ${r.reason}`, structured: r };
    }
    case "project":
      return { text: recommendProject(input?.completedCourseSlugs) };
    case "weak": {
      const w = detectWeakTopics();
      return { text: w.length ? `موضوعات نیازمند تمرین: ${w.join("، ")}` : "دادهٔ کافی برای تشخیص موضوع ضعیف وجود ندارد." };
    }
    default:
      return { text: "اقدام نامشخص در Nova Path." };
  }
}
