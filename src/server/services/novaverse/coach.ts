// Nova Coach — the NovaVerse half of Nova AI.
//
// This is deliberately the INTERNAL rule engine: deterministic, explainable and
// offline. Every recommendation states the evidence behind it ("skill CSS is
// your lowest branch", "quiz pass rate 40% over 5 attempts"), so the learner can
// disagree with the advice. No external model is called here, and no personal
// data leaves the server. When an external provider adapter is enabled for
// /nova, NovaVerse still works because this module never depends on it.
import { getSkill, type SkillProgressView } from "@/features/novaverse/skills";
import type { QuestView } from "@/features/novaverse/quests";

export type CoachDifficulty = "supportive" | "balanced" | "challenging";

export interface CoachEvidence {
  level: number;
  skills: SkillProgressView[];
  bosses: Array<{ key: string; title: string; defeated: boolean; regionUnlocked: boolean; percent: number }>;
  dailyQuests: QuestView[];
  weeklyQuests: QuestView[];
  quiz: { passed: number; taken: number };
  streakDays: number;
  seasonTitle: string;
  seasonFocusSkill: string;
  dayKey: string;
}

export interface CoachStep {
  kind: "lesson" | "exercise" | "quest" | "boss" | "season";
  title: string;
  reason: string;
  href: string;
  cta: string;
}

export interface CoachPlan {
  headline: string;
  diagnosis: string;
  focusSkill: { key: string; title: string; level: number; reason: string } | null;
  difficulty: CoachDifficulty;
  difficultyReason: string;
  steps: CoachStep[];
}

const DIFFICULTY_LABELS: Record<CoachDifficulty, string> = {
  supportive: "پشتیبان (مرور و تمرین کوتاه)",
  balanced: "متعادل (تمرین + پیشروی)",
  challenging: "چالشی (باس و تمرین سخت)",
};

export function coachDifficultyLabel(difficulty: CoachDifficulty): string {
  return DIFFICULTY_LABELS[difficulty];
}

/**
 * Build the plan. Pure: same evidence → same plan, which is what makes the
 * advice testable and auditable.
 */
export function buildCoachPlan(evidence: CoachEvidence): CoachPlan {
  const passRate = evidence.quiz.taken > 0 ? evidence.quiz.passed / evidence.quiz.taken : null;

  // Weakest branch with a real course behind it. Ties keep catalogue order.
  const ranked = [...evidence.skills].sort((a, b) => a.xp - b.xp || a.level - b.level);
  const focus = ranked[0] ?? null;
  const focusSkill = focus
    ? {
        key: focus.key,
        title: focus.title,
        level: focus.level,
        reason:
          focus.xp === 0
            ? `هنوز در شاخهٔ ${focus.title} فعالیتی ثبت نشده؛ بهترین شروع همین‌جاست.`
            : `کم‌ترین امتیاز مهارتی (${focus.xp}) در شاخهٔ ${focus.title} است؛ تمرکز روی آن بیشترین اثر را دارد.`,
      }
    : null;

  const difficulty: CoachDifficulty =
    passRate !== null && evidence.quiz.taken >= 3 && passRate < 0.6
      ? "supportive"
      : passRate !== null && evidence.quiz.taken >= 3 && passRate >= 0.8 && evidence.level >= 4
        ? "challenging"
        : "balanced";

  const difficultyReason =
    passRate === null
      ? "دادهٔ کافی از آزمون‌ها نیست؛ سطح متعادل انتخاب شد و با هر آزمون دقیق‌تر می‌شود."
      : evidence.quiz.taken >= 3 && passRate < 0.6
        ? `نرخ قبولی آزمون‌ها ${Math.round((passRate ?? 0) * 100)}٪ در ${evidence.quiz.taken} تلاش است؛ اول تثبیت، بعد سختی بیشتر.`
        : passRate >= 0.8 && evidence.level >= 4
          ? `نرخ قبولی ${Math.round(passRate * 100)}٪ است؛ آمادهٔ چالش سخت‌تری هستی.`
          : `نرخ قبولی ${Math.round(passRate * 100)}٪؛ سطح فعلی متناسب نگه داشته شد.`;

  const steps: CoachStep[] = [];

  if (focusSkill) {
    const skill = getSkill(focusSkill.key);
    steps.push({
      kind: "lesson",
      title: `دورهٔ ${skill?.title ?? focusSkill.title} را ادامه بده`,
      reason: focusSkill.reason,
      href: skill ? `/courses/${skill.courseSlug}` : "/courses",
      cta: "ادامهٔ دوره",
    });
    steps.push({
      kind: "exercise",
      title: "یک تمرین واقعی از همین شاخه",
      reason: "تمرین با ارزیابی سرور، مهارت را تثبیت می‌کند و به شاخهٔ مهارتی امتیاز می‌دهد.",
      href: "/exercises",
      cta: "تمرین‌ها",
    });
  }

  // Quest suggestion: prefer an incomplete daily quest whose metric matches the
  // focus area; never repeat a claimed quest for the same period.
  const openDaily = evidence.dailyQuests.filter((quest) => !quest.claimed);
  const preferred =
    openDaily.find((quest) => !quest.completed && quest.metric.includes(focusSkill?.key ?? "___")) ??
    openDaily.find((quest) => !quest.completed) ??
    openDaily[0];
  if (preferred) {
    steps.push({
      kind: "quest",
      title: preferred.title,
      reason: preferred.completed
        ? "امروز کامل شده — پاداشش را بگیر تا امتیازت ثبت شود."
        : `مأموریت امروز با شواهد فعلی‌ات هم‌خوان است (${preferred.progress}/${preferred.target}).`,
      href: "/novaverse/quests",
      cta: preferred.completed ? "دریافت پاداش" : preferred.cta,
    });
  }

  const nextBoss = evidence.bosses.find((boss) => !boss.defeated && boss.regionUnlocked);
  if (nextBoss && (difficulty !== "supportive" || evidence.level >= 2)) {
    steps.push({
      kind: "boss",
      title: `نبرد با ${nextBoss.title}`,
      reason: `منطقه باز است و ${nextBoss.percent}٪ مراحل این باس ثبت شده؛ ارزیابی کد/آزمون واقعی است.`,
      href: "/novaverse/bosses",
      cta: "شروع نبرد",
    });
  }

  steps.push({
    kind: "season",
    title: `${evidence.seasonTitle} — مهارت کانونی`,
    reason: `مهارت کانونی این فصل ${getSkill(evidence.seasonFocusSkill)?.title ?? evidence.seasonFocusSkill} است؛ مأموریت‌های فصل از همین‌جا امتیاز می‌گیرند.`,
    href: "/novaverse/seasons",
    cta: "دیدن فصل",
  });

  const headline =
    evidence.level >= 10
      ? "در مسیر استادی هستی؛ حالا عمق مهم‌تر از سرعت است."
      : evidence.level >= 4
        ? "خوب پیش می‌روی؛ روی ضعیف‌ترین شاخه تمرکز کن."
        : "شروع مسیر؛ با سه قدم کوچک امروز، ریتم می‌سازیم.";

  return {
    headline,
    diagnosis:
      evidence.quiz.taken === 0
        ? "برای تحلیل دقیق‌تر، یک آزمون درس هم بده؛ تا آن موقع پیشنهادها بر پایهٔ پیشرفت درس/تمرین است."
        : `از ${evidence.quiz.taken} تلاش آزمون، ${evidence.quiz.passed} قبولی ثبت شده است.`,
    focusSkill,
    difficulty,
    difficultyReason,
    steps: steps.slice(0, 5),
  };
}

/** Evidence adapter: build the coach input from already-loaded context. */
export function buildCoachEvidence(input: {
  level: number;
  skills: SkillProgressView[];
  bosses: Array<{ key: string; title: string; defeated: boolean; regionUnlocked: boolean; percent: number }>;
  dailyQuests: QuestView[];
  weeklyQuests: QuestView[];
  quiz: { passed: number; taken: number };
  streakDays: number;
  seasonTitle: string;
  seasonFocusSkill: string;
  dayKey: string;
}): CoachEvidence {
  return { ...input };
}
