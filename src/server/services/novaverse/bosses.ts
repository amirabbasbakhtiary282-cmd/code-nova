// Boss battles service.
//
// Server-authoritative by construction:
//   • code steps are re-checked with the same validator the lab uses
//     (checkExerciseSubmission → content-aware simpleCheck);
//   • quiz steps are graded against the course final-exam bank, whose answer
//     key never leaves the server;
//   • a step is recorded once (unique index) and pays XP once;
//   • defeating the boss grants its cosmetic + fires achievement evaluation on
//     the next context load (no client claim involved).
import { levelFromXp } from "@/features/gamification/level";
import { NOVAVERSE_TIMEZONE, REWARDS, SKILL_XP } from "@/features/novaverse/config";
import { BOSSES, buildBossView, getBoss, type BossDefinition, type BossStep, type BossView } from "@/features/novaverse/bosses";
import { buildWorldView } from "@/features/novaverse/worlds";
import { getRegion } from "@/features/novaverse/worlds";
import { skillForCourse, skillLevelFromXp } from "@/features/novaverse/skills";
import { SKILLS } from "@/features/novaverse/skills";
import { getCourseFinalExam, getPublicQuizQuestions } from "@/content/quizzes";
import { checkExerciseSubmission } from "@/server/services/exercise-validation";
import { analyzeComplexity, reviewCode } from "@/server/ai/engine/code";
import { awardBonus } from "./xp";
import { courseForExercise } from "./xp";
import type { AppRepositories } from "@/server/repositories";
import type { PublicQuizQuestion } from "@/types";

export interface BossCard extends BossView {
  requiredLevel: number;
  levelMet: boolean;
  regionUnlocked: boolean;
  /** Sanitized quiz question for the current step (answers never included). */
  currentQuizQuestion: PublicQuizQuestion | null;
  exerciseHref: string | null;
}

export interface BossBoard {
  level: number;
  bosses: BossCard[];
  defeatedCount: number;
  totalCount: number;
}

async function playerLevelAndSkills(repos: AppRepositories, userId: number, seasonId: string) {
  const profile = await repos.novaverse.ensureProfile(userId, seasonId);
  const rows = await repos.novaverse.listSkills(userId);
  const skillXp = new Map(rows.map((row) => [row.skillKey, row.xp]));
  const levels: Record<string, number> = {};
  for (const skill of SKILLS) levels[skill.key] = skillLevelFromXp(skillXp.get(skill.key) ?? 0);
  return { level: levelFromXp(profile.xpTotal), levels };
}

export function quizQuestionFor(step: BossStep): PublicQuizQuestion | null {
  if (step.kind !== "quiz") return null;
  const questions = getPublicQuizQuestions("course", step.courseSlug);
  return questions?.find((question) => question.id === step.questionId) ?? null;
}

export async function loadBossBoard(
  repos: AppRepositories,
  userId: number,
  seasonId: string,
): Promise<BossBoard> {
  const [stepRows, { level, levels }] = await Promise.all([
    repos.novaverse.listBossSteps(userId),
    playerLevelAndSkills(repos, userId, seasonId),
  ]);
  const stepsByBoss = new Map<string, string[]>();
  for (const row of stepRows) {
    const list = stepsByBoss.get(row.bossKey) ?? [];
    list.push(row.stepKey);
    stepsByBoss.set(row.bossKey, list);
  }
  const world = buildWorldView({ level, skills: levels }, []);
  const cards: BossCard[] = BOSSES.map((boss) => {
    const completed = stepsByBoss.get(boss.key) ?? [];
    const view = buildBossView(boss, {
      completedSteps: completed,
      defeated: boss.steps.length > 0 && boss.steps.every((step) => completed.includes(step.key)),
    });
    const region = world.find((item) => item.key === boss.regionKey);
    return {
      ...view,
      requiredLevel: boss.requiredLevel,
      levelMet: level >= boss.requiredLevel,
      regionUnlocked: region ? region.state !== "locked" : false,
      currentQuizQuestion: view.currentStep ? quizQuestionFor(view.currentStep) : null,
      exerciseHref:
        view.currentStep && view.currentStep.kind === "code"
          ? `/lab?exercise=${encodeURIComponent(view.currentStep.exerciseSlug)}&novaverse=boss&boss=${encodeURIComponent(boss.key)}&step=${encodeURIComponent(view.currentStep.key)}`
          : null,
    };
  });
  return {
    level,
    bosses: cards,
    defeatedCount: cards.filter((card) => card.defeated).length,
    totalCount: cards.length,
  };
}

export interface BossSubmissionFeedback {
  title: string;
  detail: string;
}

export type BossStepResult =
  | {
      ok: true;
      passed: boolean;
      alreadyRecorded: boolean;
      awardedXp: number;
      awardedCoins: number;
      bossDefeated: boolean;
      percent: number;
      level: number;
      feedback: BossSubmissionFeedback[];
      message: string;
    }
  | { ok: false; reason: "unknown-boss" | "unknown-step" | "locked" | "invalid-input" | "failed-check" };

/**
 * Verify one boss step. The payload is never trusted: `code` is a JSON editor
 * snapshot re-checked by the exercise validator, and `selectedOptionIds` are
 * graded against the answer key.
 */
export async function submitBossStep(
  repos: AppRepositories,
  userId: number,
  input: {
    bossKey: string;
    stepKey: string;
    code?: unknown;
    selectedOptionIds?: string[];
  },
  options: { now?: Date; timeZone?: string; seasonId: string },
): Promise<BossStepResult> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const boss = getBoss(input.bossKey);
  if (!boss) return { ok: false, reason: "unknown-boss" };
  const step = boss.steps.find((item) => item.key === input.stepKey);
  if (!step) return { ok: false, reason: "unknown-step" };

  const { level, levels } = await playerLevelAndSkills(repos, userId, options.seasonId);
  const region = getRegion(boss.regionKey);
  const regionState = buildWorldView({ level, skills: levels }, []).find((item) => item.key === boss.regionKey)?.state;
  if (level < boss.requiredLevel || regionState === "locked") return { ok: false, reason: "locked" };

  const existing = await repos.novaverse.listBossSteps(userId);
  const alreadyDone = existing.some((row) => row.bossKey === boss.key && row.stepKey === step.key);

  let passed = false;
  let feedback: BossSubmissionFeedback[] = [];

  if (step.kind === "code") {
    const check = await checkExerciseSubmission(step.exerciseSlug, input.code);
    if (!check.ok) {
      if (check.reason === "failed-check") {
        return {
          ok: true,
          passed: false,
          alreadyRecorded: alreadyDone,
          awardedXp: 0,
          awardedCoins: 0,
          bossDefeated: false,
          percent: percentFor(boss, existing),
          level,
          feedback: codeFeedback(input.code, step),
          message: "ارزیابی سرور قبول نکرد؛ کدت را اصلاح کن و دوباره ثبت کن.",
        };
      }
      return { ok: false, reason: "failed-check" };
    }
    passed = true;
    feedback = codeFeedback(input.code, step).filter((item) => item.title !== "ارزیابی");
  } else {
    const questions = getCourseFinalExam(step.courseSlug) ?? [];
    const question = questions.find((item) => item.id === step.questionId);
    if (!question) return { ok: false, reason: "unknown-step" };
    const selected = Array.isArray(input.selectedOptionIds) ? input.selectedOptionIds.slice(0, 12) : [];
    if (selected.length === 0) return { ok: false, reason: "invalid-input" };
    passed = sameSelection(selected, question.correctOptionIds);
    feedback = [
      {
        title: passed ? "پاسخ درست" : "پاسخ نادرست",
        detail: question.explanation,
      },
    ];
    if (!passed) {
      return {
        ok: true,
        passed: false,
        alreadyRecorded: alreadyDone,
        awardedXp: 0,
        awardedCoins: 0,
        bossDefeated: false,
        percent: percentFor(boss, existing),
        level,
        feedback,
        message: "پاسخ درست نبود؛ توضیح کوتاه را بخوان و دوباره تلاش کن.",
      };
    }
  }

  // Verified. Record the step (idempotent) and pay its reward exactly once.
  const recorded = alreadyDone ? false : await repos.novaverse.recordBossStep(userId, boss.key, step.key);
  let awardedXp = 0;
  let awardedCoins = 0;
  if (recorded) {
    const courseSlug = step.kind === "code" ? courseForExercise(step.exerciseSlug) : step.courseSlug;
    const skill = courseSlug ? skillForCourse(courseSlug) : null;
    const award = await awardBonus(repos, userId, {
      source: "boss_step",
      sourceKey: `${boss.key}:${step.key}`,
      xp: REWARDS.bossStep.xp,
      coins: REWARDS.bossStep.coins,
      skillKey: skill?.key ?? null,
      skillXp: SKILL_XP.bossStep,
      now,
      timeZone: tz,
    });
    awardedXp += award.awardedXp;
    awardedCoins += award.awardedCoins;
  }

  const updatedSteps = recorded
    ? [...existing, { bossKey: boss.key, stepKey: step.key }]
    : existing;
  const complete = boss.steps.every((item) =>
    updatedSteps.some((row) => row.bossKey === boss.key && row.stepKey === item.key),
  );
  let bossDefeated = false;
  if (complete) {
    // Boss completion bonus is idempotent via its own ledger key: the first
    // completion inserts the row, every later attempt is a no-op.
    const award = await awardBonus(repos, userId, {
      source: "boss",
      sourceKey: boss.key,
      xp: REWARDS.bossComplete.xp,
      coins: REWARDS.bossComplete.coins,
      skillXp: SKILL_XP.bossComplete,
      skillKey: region ? skillForCourse(region.courseSlugs[0])?.key ?? null : null,
      now,
      timeZone: tz,
    });
    bossDefeated = award.newEvents > 0;
    awardedXp += award.awardedXp;
    awardedCoins += award.awardedCoins;
    // Cosmetic reward (unique per user+item).
    await repos.novaverse.grantItem(userId, boss.rewardItemKey, "boss");
  }

  const profile = await repos.novaverse.ensureProfile(userId, options.seasonId);
  return {
    ok: true,
    passed: true,
    alreadyRecorded: !recorded,
    awardedXp,
    awardedCoins,
    bossDefeated,
    percent: percentFor(boss, updatedSteps),
    level: levelFromXp(profile.xpTotal),
    feedback: [
      ...feedback,
      {
        title: "بازخورد Nova",
        detail: bossDefeated
          ? `باس «${boss.title}» سقوط کرد. مراحل با ارزیابی واقعی سرور تأیید شدند؛ جایزهٔ تزئینی به کوله‌پشتی اضافه شد.`
          : "این مرحله ثبت شد. یک قدم دیگر تا شکست کامل باس باقی مانده است.",
      },
    ],
    message: bossDefeated ? "باس شکست خورد!" : "مرحله تأیید شد.",
  };
}

function percentFor(boss: BossDefinition, rows: Array<{ bossKey: string; stepKey: string }>): number {
  if (boss.steps.length === 0) return 0;
  const done = boss.steps.filter((step) => rows.some((row) => row.bossKey === boss.key && row.stepKey === step.key)).length;
  return Math.round((done / boss.steps.length) * 100);
}

function sameSelection(selected: string[], correct: string[]): boolean {
  const a = [...new Set(selected)].sort();
  const b = [...new Set(correct)].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Transparent code feedback from the internal Nova code engine. */
function codeFeedback(rawCode: unknown, step: BossStep & { kind: "code" }): BossSubmissionFeedback[] {
  let source = "";
  if (typeof rawCode === "string") {
    try {
      const parsed = JSON.parse(rawCode) as Record<string, unknown>;
      const candidate = [parsed.js, parsed.html, parsed.css].find((value) => typeof value === "string" && value.trim().length > 0);
      if (typeof candidate === "string") source = candidate;
    } catch {
      source = "";
    }
  }
  if (!source) {
    return [{ title: "ارزیابی", detail: "کد خالی است؛ ابتدا در آزمایشگاه کد بنویس." }];
  }
  const findings = reviewCode(source, step.language).slice(0, 4);
  const complexity = analyzeComplexity(source, step.language);
  const feedback: BossSubmissionFeedback[] = findings.map((finding) => ({
    title: finding.severity === "critical" ? "نکتهٔ مهم" : "پیشنهاد",
    detail: `${finding.message}${finding.suggestion ? ` → ${finding.suggestion}` : ""}`,
  }));
  feedback.push({
    title: "پیچیدگی",
    detail: `امتیاز خوانایی ${complexity.readabilityScore}/۱۰۰ (${complexity.band})؛ ${complexity.nonEmptyLines} خط مؤثر، عمق تودرتویی ${complexity.maxNestingDepth}.`,
  });
  return feedback;
}
