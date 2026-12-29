// Boss battles — multi-step challenges with REAL server-side evaluation.
//
// Two honest step kinds, both graded on the server and never trusted from the
// browser:
//   • "code" — a real runner-enabled exercise from the published catalogue.
//     The learner writes code in the existing /lab workspace; the server
//     re-runs the exercise check (src/server/services/exercise-validation.ts)
//     on the submitted buffers.
//   • "quiz" — a question from the course's final exam bank
//     (src/content/quizzes). The answer key never reaches the client; the
//     server grades the selected option ids.
//
// There is no "you won" button: a boss is defeated only when every step has
// been verified, and each verification is recorded once (unique per user,
// boss, step).
import { lessonExercises, type LessonExerciseItem } from "@/content/courses";
import { getCourseFinalExam } from "@/content/quizzes";

export interface BossCodeStep {
  kind: "code";
  key: string;
  title: string;
  exerciseSlug: string;
  language: string;
  difficulty: "easy" | "challenge";
}

export interface BossQuizStep {
  kind: "quiz";
  key: string;
  title: string;
  courseSlug: string;
  questionId: string;
}

export type BossStep = BossCodeStep | BossQuizStep;

export interface BossDefinition {
  key: string;
  title: string;
  regionKey: string;
  tagline: string;
  glyph: string;
  /** General level required to challenge the boss. */
  requiredLevel: number;
  /** Learning reward for defeating it (cosmetic item key). */
  rewardItemKey: string;
  steps: BossStep[];
}

const runnersByCourse = new Map<string, LessonExerciseItem[]>();
for (const exercise of lessonExercises) {
  if (!exercise.runnerAvailable) continue;
  const list = runnersByCourse.get(exercise.courseSlug) ?? [];
  list.push(exercise);
  runnersByCourse.set(exercise.courseSlug, list);
}
for (const list of runnersByCourse.values()) {
  // Challenge exercises first, then stable slug order — deterministic content.
  list.sort((a, b) => {
    if (a.difficulty !== b.difficulty) return a.difficulty === "challenge" ? -1 : 1;
    return a.slug.localeCompare(b.slug);
  });
}

function codeSteps(courseSlug: string, count: number, offset = 0): BossCodeStep[] {
  const pool = runnersByCourse.get(courseSlug) ?? [];
  if (pool.length === 0) return [];
  const steps: BossCodeStep[] = [];
  for (let index = 0; index < count; index += 1) {
    const exercise = pool[(offset + index) % pool.length];
    steps.push({
      kind: "code",
      key: `${courseSlug}:${exercise.slug}`,
      title: exercise.title,
      exerciseSlug: exercise.slug,
      language: exercise.language,
      difficulty: exercise.difficulty,
    });
  }
  return steps;
}

function quizSteps(courseSlug: string, count: number, offset = 0): BossQuizStep[] {
  const exam = getCourseFinalExam(courseSlug) ?? [];
  if (exam.length === 0) return [];
  const steps: BossQuizStep[] = [];
  for (let index = 0; index < count; index += 1) {
    const question = exam[(offset + index) % exam.length];
    steps.push({
      kind: "quiz",
      key: `${courseSlug}:${question.id}`,
      title: question.topic,
      courseSlug,
      questionId: question.id,
    });
  }
  return steps;
}

/** Mixed boss: challenge exercises from the three browser courses. */
function mixedCodeSteps(): BossCodeStep[] {
  const pool = ["js-intro", "css-fundamentals", "html-basics"]
    .flatMap((courseSlug) => (runnersByCourse.get(courseSlug) ?? []).filter((item) => item.difficulty === "challenge"))
    .sort((a, b) => a.slug.localeCompare(b.slug));
  return pool.slice(0, 3).map((exercise) => ({
    kind: "code" as const,
    key: `mixed:${exercise.slug}`,
    title: exercise.title,
    exerciseSlug: exercise.slug,
    language: exercise.language,
    difficulty: exercise.difficulty,
  }));
}

export const BOSSES: BossDefinition[] = [
  {
    key: "html-gatekeeper",
    title: "نگهبان دروازهٔ HTML",
    regionKey: "starter-village",
    tagline: "ساختار صفحه را ثابت کن تا دروازه باز شود.",
    glyph: "🗿",
    requiredLevel: 1,
    rewardItemKey: "badge-html-gatekeeper",
    steps: codeSteps("html-basics", 3),
  },
  {
    key: "css-sorcerer",
    title: "جادوگر رنگ‌ها",
    regionKey: "paint-forest",
    tagline: "چیدمان و استایل، طلسم این جادوگر است.",
    glyph: "🧙",
    requiredLevel: 2,
    rewardItemKey: "frame-forest",
    steps: codeSteps("css-fundamentals", 3),
  },
  {
    key: "js-hydra",
    title: "هیدرای منطق",
    regionKey: "logic-canyon",
    tagline: "هر سر این هیدرا یک تابع است؛ همه را شکست بده.",
    glyph: "🐉",
    requiredLevel: 4,
    rewardItemKey: "badge-js-hydra",
    steps: codeSteps("js-intro", 3),
  },
  {
    key: "mixed-commander",
    title: "فرماندهٔ ترکیبی",
    regionKey: "component-peaks",
    tagline: "سه مهارت، سه آزمون؛ فقط کد واقعی قبول است.",
    glyph: "🛡️",
    requiredLevel: 6,
    rewardItemKey: "frame-peaks",
    steps: mixedCodeSteps(),
  },
  {
    key: "data-kraken",
    title: "کراکن داده",
    regionKey: "data-ocean",
    tagline: "کوئری، سرور و اسکریپت؛ دانشت را با آزمون پایان دوره ثابت کن.",
    glyph: "🐙",
    requiredLevel: 8,
    rewardItemKey: "frame-ocean",
    steps: [...quizSteps("sql", 1), ...quizSteps("python", 1), ...quizSteps("nodejs", 1)],
  },
  {
    key: "algorithm-archon",
    title: "فرمانروای الگوریتم",
    regionKey: "algorithm-summit",
    tagline: "پیچیدگی، نسخه‌بندی و تفکر الگوریتمی — آخرین آزمون نووا.",
    glyph: "👾",
    requiredLevel: 10,
    rewardItemKey: "title-archon",
    steps: [...quizSteps("algorithms", 2), ...quizSteps("git-github", 1)],
  },
];

const BOSS_BY_KEY = new Map(BOSSES.map((boss) => [boss.key, boss]));

export function getBoss(key: string): BossDefinition | null {
  return BOSS_BY_KEY.get(key) ?? null;
}

export function getBossForRegion(regionKey: string): BossDefinition | null {
  return BOSSES.find((boss) => boss.regionKey === regionKey) ?? null;
}

export interface BossProgressInput {
  /** Step keys already verified for this boss. */
  completedSteps: readonly string[];
  defeated: boolean;
}

export interface BossView extends BossDefinition {
  completedStepKeys: string[];
  /** 0..100 across steps. */
  percent: number;
  defeated: boolean;
  currentStep: BossStep | null;
}

export function buildBossView(boss: BossDefinition, progress: BossProgressInput): BossView {
  const done = new Set(progress.completedSteps);
  const completedStepKeys = boss.steps.filter((step) => done.has(step.key)).map((step) => step.key);
  const percent = boss.steps.length === 0 ? 0 : Math.round((completedStepKeys.length / boss.steps.length) * 100);
  const defeated = progress.defeated || (boss.steps.length > 0 && completedStepKeys.length === boss.steps.length);
  return {
    ...boss,
    completedStepKeys,
    percent,
    defeated,
    currentStep: boss.steps.find((step) => !done.has(step.key)) ?? null,
  };
}

/**
 * Daily challenge rotation: one real runner exercise per local day, stable for
 * everyone that day but different the next. Using the content catalogue (not
 * a paid API) keeps it deterministic and free.
 */
export function dailyChallengeFor(dayKeyValue: string): LessonExerciseItem | null {
  const pool = lessonExercises.filter((exercise) => exercise.runnerAvailable);
  if (pool.length === 0) return null;
  const numeric = Number(dayKeyValue.replaceAll("-", ""));
  const index = Number.isFinite(numeric) ? numeric % pool.length : 0;
  return pool[index];
}
