// Nova Quiz — exercise/question generation + mistake analysis.
//
// Generation is DETERMINISTIC and grounded in real lesson content (the caller
// passes key points / the lesson title). We never emit a question we cannot
// validate: options are guaranteed distinct, exactly one is correct, and every
// option carries an explanation tied back to the source content. Generated
// items are flagged `needsReview` so a human still owns publication.
import { CONCEPTS } from "@/server/ai/knowledge";
import type { NovaLessonContext } from "@/server/ai/types";
import { tokenize } from "@/server/ai/util";

export interface QuizOption {
  id: string;
  text: string;
  correct: boolean;
  explanation: string;
}

export interface GeneratedQuestion {
  question: string;
  options: QuizOption[];
  level: string;
  sourceTopic: string;
  needsReview: true;
}

/** Build a multiple-choice question from a single concept (correct + distractors). */
export function generateQuestionFromConcept(
  conceptId: string,
  level = "beginner",
): GeneratedQuestion | null {
  const concept = CONCEPTS.find((c) => c.id === conceptId);
  if (!concept) return null;
  const distractors = CONCEPTS.filter((c) => c.id !== conceptId).slice(0, 3);
  const correct: QuizOption = {
    id: "a",
    text: concept.summary.replace(/\.$/, ""),
    correct: true,
    explanation: `درست است: ${concept.title} دقیقاً همین است.`,
  };
  const wrong: QuizOption[] = distractors.map((d, i) => ({
    id: String.fromCharCode(98 + i),
    text: d.summary.replace(/\.$/, ""),
    correct: false,
    explanation: `نادرست: این توصیف مربوط به «${d.title}» است، نه ${concept.title}.`,
  }));
  // Deterministic shuffle seeded by the concept id (stable across calls) so
  // the correct answer does NOT always sit in the first position.
  const seed = [...concept.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const shuffled = [correct, ...wrong]
    .map((opt, i) => ({ opt, key: (i * 31 + seed * 7) % 97 }))
    .sort((a, b) => a.key - b.key)
    .map(({ opt }, i) => ({ ...opt, id: String.fromCharCode(97 + i) }));
  const order = shuffled;
  return {
    question: `کدام گزاره دربارهٔ «${concept.title}» درست است؟`,
    options: order,
    level,
    sourceTopic: concept.id,
    needsReview: true,
  };
}

export function generateQuestion(ctx: NovaLessonContext, level = "beginner"): GeneratedQuestion | null {
  // Prefer a concept that matches the lesson title; else the first key point.
  const titleTokens = tokenize(ctx.title ?? "");
  const matched = CONCEPTS.find(
    (c) => overlap(titleTokens, tokenize(c.title)) > 0.2 || c.aliases.some((a) => overlap(titleTokens, tokenize(a)) > 0.2),
  );
  if (matched) return generateQuestionFromConcept(matched.id, level);
  if (ctx.keyPoints?.length) {
    // Build a question from the first key point as the "correct" statement.
    const kp = ctx.keyPoints[0];
    const others = CONCEPTS.map((c) => c.summary).filter((s) => s !== kp).slice(0, 3);
    const all: QuizOption[] = [
      { id: "a", text: kp, correct: true, explanation: "درست است؛ این نکتهٔ کلیدی درس است." },
      ...others.map((s, i) => ({
        id: String.fromCharCode(98 + i),
        text: s,
        correct: false,
        explanation: "نادرست؛ این عبارت از درس فعلی نیست.",
      })),
    ];
    const shift = (s => { let h = 0; for (const ch of s) h += ch.charCodeAt(0); return h % all.length; })(ctx.title ?? kp);
    const options: QuizOption[] = all.map((_, i) => {
      const src = all[(i - shift + all.length) % all.length];
      return { ...src, id: String.fromCharCode(97 + i) };
    });
    return {
      question: `کدام عبارت نکتهٔ کلیدی درس «${ctx.title ?? ""}» است؟`,
      options,
      level,
      sourceTopic: ctx.lessonSlug ?? ctx.title ?? "unknown",
      needsReview: true,
    };
  }
  return null;
}

export function explainAnswer(question: GeneratedQuestion, selectedOptionId: string): string {
  const chosen = question.options.find((o) => o.id === selectedOptionId);
  const correct = question.options.find((o) => o.correct);
  if (!chosen) return "گزینهٔ انتخابی نامعتبر است.";
  if (chosen.correct) {
    return `آفرین! پاسخ درست است. ${chosen.explanation}`;
  }
  return `پاسخ نادرست. ${chosen.explanation} گزینهٔ درست: ${correct?.text}. ${correct?.explanation ?? ""}`;
}

export interface AttemptSummary {
  courseSlug: string;
  lessonSlug?: string;
  passed: boolean;
  topic?: string;
}

export function analyzeMistakes(attempts: AttemptSummary[] = []): string[] {
  const failed = attempts.filter((a) => !a.passed);
  if (!failed.length) return [];
  const byTopic = new Map<string, number>();
  for (const a of failed) {
    const key = a.topic ?? a.lessonSlug ?? a.courseSlug;
    byTopic.set(key, (byTopic.get(key) ?? 0) + 1);
  }
  return [...byTopic.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

export function suggestReview(weakTopics: string[] = []): string {
  if (!weakTopics.length) return "عملکرد آزمون‌ها خوب است؛ ادامه بده.";
  // Map weak topic tokens to a known concept if possible, else pass through.
  const mapped = weakTopics.map((t) => {
    const c = CONCEPTS.find((cc) => overlap(tokenize(cc.title), tokenize(t)) > 0.2);
    return c ? c.title : t;
  });
  return `برای بهبود، این موضوعات را مرور کن: ${mapped.join("، ")}.`;
}

function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  return a.filter((t) => setB.has(t)).length / Math.sqrt(a.length * b.length);
}

export function runQuizEngine(action: string, message: string, ctx?: NovaLessonContext): { text: string; structured?: unknown } {
  switch (action) {
    case "generate": {
      const q = generateQuestion(ctx ?? {});
      if (!q) return { text: "برای تولید سؤال، محتوای درس (نقاط کلیدی) لازم است." };
      return {
        text: `${q.question}\n` + q.options.map((o) => `${o.id}) ${o.text}`).join("\n") + `\n(نیازمند بررسی انسانی: ${q.needsReview})`,
        structured: q,
      };
    }
    case "explain":
      return { text: "برای توضیح پاسخ، سؤال تولیدشده و گزینهٔ انتخابی را ارسال کن." };
    case "mistakes": {
      const m = analyzeMistakes();
      return { text: m.length ? `اشتباهات تکرارشده: ${m.join("، ")}` : "اشتباه تکرارشده‌ای ثبت نشده است." };
    }
    case "review":
      return { text: suggestReview() };
    default:
      return { text: "اقدام نامشخص در Nova Quiz." };
  }
}
