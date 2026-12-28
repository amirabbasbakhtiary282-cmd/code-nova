// Nova Tutor — internal lesson-grounded teaching engine.
//
// Answers stay anchored to (a) the live lesson context the caller passes and
// (b) the curated concept library. It never invents facts: when nothing
// matches, it says so and offers a concrete debugging path instead of a
// fabricated answer. Critically, for exercise help it returns STAGED hints and
// withholds the final answer on the first request, per product policy.
import { CONCEPTS } from "@/server/ai/knowledge";
import type { NovaLessonContext } from "@/server/ai/types";
import { normalizeFa, overlapScore, tokenize } from "@/server/ai/util";

export function explainConcept(topic: string): string | null {
  const key = normalizeFa(topic);
  const concept = CONCEPTS.find(
    (c) =>
      c.id === key ||
      c.aliases.some((a) => normalizeFa(a) === key) ||
      overlapScore(tokenize(c.title), tokenize(topic)) > 0.3,
  );
  if (!concept) return null;
  let out = `${concept.title}\n${concept.summary}`;
  if (concept.example) out += `\n\nمثال (${concept.example.language}):\n${concept.example.code}`;
  if (concept.commonMistakes.length) {
    out += "\n\nاشتباهات رایج:\n" + concept.commonMistakes.map((m) => `• ${m}`).join("\n");
  }
  return out;
}

/** Build staged hints for an exercise from the lesson context (no final answer). */
export function buildStagedHints(ctx?: NovaLessonContext): string[] {
  const hints: string[] = [];
  if (ctx?.keyPoints?.length) {
    hints.push(`ابتدا هدف تمرین را با نقاط کلیدی درس هم‌تراز کن: ${ctx.keyPoints[0]}`);
  }
  if (ctx?.mistakes?.length) {
    hints.push(`مراقب این اشتباه رایج باش: ${ctx.mistakes[0].mistake} — ${ctx.mistakes[0].fix}`);
  }
  hints.push("گام‌به‌گام پیش برو: ورودی را مشخص کن، حالت را مدل کن، سپس خروجی را برگردان.");
  if (ctx?.relatedLessonSlug) {
    hints.push(`اگر گیر کردی، درس مرتبط «${ctx.relatedLessonSlug}» را مرور کن.`);
  }
  hints.push("پیش از پرسیدن راه‌حل نهایی، پیاده‌سازی خود را با یک مثال کوچک تست کن.");
  return hints;
}

export function generateHint(ctx?: NovaLessonContext, step = 0): { text: string; isFinalWithheld: boolean } {
  const hints = buildStagedHints(ctx);
  const idx = Math.max(0, Math.min(step, hints.length - 1));
  // We deliberately never return the final answer here; the last "hint" is
  // still guidance, not a solution. The UI can label it clearly.
  return { text: hints[idx], isFinalWithheld: idx === hints.length - 1 };
}

export interface AnswerResult {
  text: string;
  matchedSource: "lesson" | "concept" | "generic";
}

export function answerQuestion(question: string, ctx?: NovaLessonContext): AnswerResult {
  const qTokens = tokenize(question);

  // 1) Try to anchor to the live lesson context (highest authority).
  if (ctx) {
    const candidates: Array<{ text: string; score: number }> = [];
    for (const kp of ctx.keyPoints ?? []) {
      candidates.push({ text: kp, score: overlapScore(qTokens, tokenize(kp)) });
    }
    for (const m of ctx.mistakes ?? []) {
      candidates.push({ text: `اشتباه رایج: ${m.mistake}. چرا: ${m.why}. اصلاح: ${m.fix}`, score: overlapScore(qTokens, tokenize(m.mistake + " " + m.why)) });
    }
    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length && candidates[0].score > 0.15) {
      return { text: `بر اساس درس «${ctx.title ?? "این بخش"}»:\n${candidates[0].text}\n\nاگر جزئیات بیشتری می‌خواهی، بخش مشخصی را بپرس.`, matchedSource: "lesson" };
    }
  }

  // 2) Fall back to the concept library: best-matching concept by alias/title.
  const best = CONCEPTS.map((c) => ({
    concept: c,
    score: Math.max(
      overlapScore(qTokens, tokenize(c.title)),
      ...c.aliases.map((a) => overlapScore(qTokens, tokenize(a))),
    ),
  })).sort((a, b) => b.score - a.score)[0];
  const conceptText = best && best.score > 0.2 ? explainConcept(best.concept.id) : null;
  if (conceptText) {
    return { text: conceptText, matchedSource: "concept" };
  }

  // 3) Generic, honest fallback — guide debugging instead of fabricating.
  return {
    text: "پاسخ دقیقی در محتوای این درس یا پایگاه دانش من نیست. به‌جای حدس، این گام‌ها را امتحان کن:\n• دقیقاً کدام خط رفتار غیرمنتظره دارد؟\n• ورودی و خروجی را با یک مثال کوچک چاپ کن.\n• پیام خطا (اگر داری) را برای «تحلیل خطا» بفرست.\n• بخش مشخصی از سؤال را بپرس تا دقیق‌تر کمک کنم.",
    matchedSource: "generic",
  };
}

export function simplify(topic: string, ctx?: NovaLessonContext): string {
  const conceptText = explainConcept(topic);
  if (conceptText) {
    // First sentence of the summary is the simplest restatement.
    const firstLine = conceptText.split("\n")[0];
    return `ساده‌شده: ${firstLine}\n\nبه زبان ساده: این یعنی ${ctx?.title ? `در ${ctx.title} ` : ""}باید ${firstLine.replace(/^[^:]+:\s*/, "")}`;
  }
  if (ctx?.keyPoints?.length) {
    return `ساده‌شده از درس: ${ctx.keyPoints[0]}`;
  }
  return "برای ساده‌سازی، موضوع یا درسی را مشخص کن تا خلاصهٔ اولیهٔ آن را بیاورم.";
}

export function suggestPractice(topic: string, level = "beginner"): string {
  const concept = CONCEPTS.find(
    (c) => c.id === normalizeFa(topic) || c.aliases.some((a) => normalizeFa(a) === normalizeFa(topic)),
  );
  if (!concept) {
    return "تمرین مشخصی برای این موضوع در پایگاه من نیست؛ بخشی از درس را انتخاب کن تا تمرین مرتبط بسازم.";
  }
  const base = `تمرین (سطح ${level}): با استفاده از «${concept.title}» یک مثال کوچک بنویس که ${concept.summary.slice(0, 60)}…`;
  const mistake = concept.commonMistakes[0] ? `\nنکته: مراقب این باش — ${concept.commonMistakes[0]}` : "";
  return base + mistake;
}

export function runTutorEngine(
  action: string,
  message: string,
  ctx?: NovaLessonContext,
): { text: string; structured?: unknown } {
  switch (action) {
    case "explain": {
      const t = explainConcept(message) ?? "برای این موضوع توضیح کتابخانه‌ای ندارم؛ عنوان دقیق‌تری بده یا بخشی از درس را بفرست.";
      return { text: t };
    }
    case "answer": {
      const r = answerQuestion(message, ctx);
      return { text: r.text, structured: r };
    }
    case "simplify":
      return { text: simplify(message, ctx) };
    case "hint": {
      const stepMatch = message.match(/گام\s*(\d+)|step\s*(\d+)/i);
      const step = stepMatch ? Number(stepMatch[1] ?? stepMatch[2]) - 1 : 0;
      const h = generateHint(ctx, step);
      return { text: h.text, structured: h };
    }
    case "practice":
      return { text: suggestPractice(message) };
    default:
      return { text: "اقدام نامشخص در Nova Tutor." };
  }
}
