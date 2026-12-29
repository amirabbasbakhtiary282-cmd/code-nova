// Nova Tutor — internal lesson-grounded teaching engine.
//
// Answers stay anchored to (a) the live lesson context the caller passes and
// (b) the curated concept library. It never invents facts: when nothing
// matches, it says so and offers a concrete debugging path instead of a
// fabricated answer. Critically, for exercise help it returns STAGED hints and
// withholds the final answer on the first request, per product policy.
import { CONCEPTS, type ConceptEntry } from "@/server/ai/knowledge";
import { retrievalGrounding, searchContent } from "@/server/ai/retrieval";
import type { NovaLessonContext, NovaSource } from "@/server/ai/types";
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
  matchedSource: "lesson" | "concept" | "retrieval" | "generic";
  sources?: NovaSource[];
  confidence?: number;
}

function findConcept(topic: string): { concept: ConceptEntry; exact: boolean } | null {
  const key = normalizeFa(topic);
  const exact = CONCEPTS.find(
    (c) => c.id === key || c.aliases.some((a) => normalizeFa(a) === key),
  );
  if (exact) return { concept: exact, exact: true };
  const scored = CONCEPTS.map((c) => ({
    concept: c,
    score: Math.max(
      overlapScore(tokenize(c.title), tokenize(topic)),
      ...c.aliases.map((a) => overlapScore(tokenize(a), tokenize(topic))),
    ),
  })).sort((a, b) => b.score - a.score)[0];
  return scored && scored.score > 0.3 ? { concept: scored.concept, exact: false } : null;
}

export interface ConceptLevels {
  simple: string;
  standard: string;
  advanced: string;
}

/**
 * The same verified concept at three depths, built only from the curated
 * entry's own fields (first-sentence simplification, full summary+example,
 * then edge cases from the mistake list). Nothing is invented for depth.
 */
export function explainAtLevels(topic: string, ctx?: NovaLessonContext): { text: string; levels: ConceptLevels; sources: NovaSource[]; confidence: number } | null {
  const found = findConcept(topic);
  if (found) {
    const { concept } = found;
    const firstSentence = concept.summary.split(/(?<=\.)\s+/)[0] ?? concept.summary;
    const levels: ConceptLevels = {
      simple: `به زبان ساده: ${firstSentence}`,
      standard: explainConcept(concept.id) ?? concept.summary,
      advanced: [
        concept.summary,
        concept.commonMistakes.length
          ? `حالت‌ها و دام‌های لبه‌ای:\n${concept.commonMistakes.map((m) => `• ${m}`).join("\n")}`
          : null,
        "برای عمیق‌ترشدن: یک مثال کوچک خودت بنویس و با ورودیِ مرزی امتحانش کن؛ دقیقاً همین‌جا است که ابهام‌ها معلوم می‌شوند.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
    return {
      text: `سطح ساده:\n${levels.simple}\n\nسطح استاندارد:\n${levels.standard}\n\nسطح پیشرفته:\n${levels.advanced}`,
      levels,
      sources: [{ kind: "concept", title: concept.title, href: "/nova", score: found.exact ? 0.95 : 0.7 }],
      confidence: found.exact ? 0.95 : 0.7,
    };
  }
  if (ctx?.keyPoints?.length) {
    const levels: ConceptLevels = {
      simple: ctx.keyPoints[0],
      standard: ctx.keyPoints.map((k) => `• ${k}`).join("\n"),
      advanced: [
        ctx.keyPoints.map((k) => `• ${k}`).join("\n"),
        ctx.mistakes?.length
          ? `دام‌های رایج این درس:\n${ctx.mistakes.map((m) => `• ${m.mistake} ← ${m.fix}`).join("\n")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
    const sources: NovaSource[] = [
      {
        kind: "lesson",
        title: ctx.title ?? "درس جاری",
        href: ctx.courseSlug && ctx.lessonSlug ? `/learn/${ctx.courseSlug}/${ctx.lessonSlug}` : undefined,
        score: 0.9,
      },
    ];
    return {
      text: `سطح ساده:\n${levels.simple}\n\nسطح استاندارد:\n${levels.standard}\n\nسطح پیشرفته:\n${levels.advanced}`,
      levels,
      sources,
      confidence: 0.9,
    };
  }
  return null;
}

/** Search the whole CodeNova catalog (lessons, exercises, concepts, articles). */
export function searchCatalog(query: string): { text: string; sources: NovaSource[]; confidence: number; results: ReturnType<typeof searchContent> } {
  const results = searchContent(query, { limit: 6 });
  if (results.length === 0) {
    return {
      text: "در محتوای فعلی کدنوا نتیجهٔ مطمئنی برای این عبارت پیدا نکردم. عبارت کوتاه‌تر یا عنوان دقیق درس/مقاله را امتحان کن؛ سؤال ساختگی نمی‌سازم.",
      sources: [],
      confidence: 0,
      results,
    };
  }
  const lines = results.map(
    (r, i) => `${i + 1}. «${r.title}» (${r.href}) — ارتباط: ${Math.round(r.score * 100)}٪\n${r.excerpt}`,
  );
  return {
    text: `مرتبط‌ترین بخش‌های کدنوا:\n${lines.join("\n\n")}`,
    sources: results.map((r) => ({ kind: r.kind, title: r.title, href: r.href, score: r.score })),
    confidence: results[0].score,
    results,
  };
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
      return {
        text: `بر اساس درس «${ctx.title ?? "این بخش"}»:\n${candidates[0].text}\n\nاگر جزئیات بیشتری می‌خواهی، بخش مشخصی را بپرس.`,
        matchedSource: "lesson",
        sources: [
          {
            kind: "lesson",
            title: ctx.title ?? "درس جاری",
            href: ctx.courseSlug && ctx.lessonSlug ? `/learn/${ctx.courseSlug}/${ctx.lessonSlug}` : undefined,
            score: Math.min(0.98, Math.round(candidates[0].score * 100) / 100),
          },
        ],
        confidence: Math.min(0.98, Math.round(candidates[0].score * 100) / 100),
      };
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
    return {
      text: conceptText,
      matchedSource: "concept",
      sources: [{ kind: "concept", title: best.concept.title, href: "/nova", score: 0.8 }],
      confidence: 0.8,
    };
  }

  // 3) Catalog retrieval: lessons/exercises/articles in CodeNova itself.
  const grounding = retrievalGrounding(question, 3);
  const top = grounding.results[0];
  if (top && top.score >= 0.4) {
    return {
      text: `پاسخ دقیق در متن درس جاری نیافتم، اما مرتبط‌ترین بخش‌های کدنوا این‌ها هستند:\n\n«${top.title}» (${top.href})\n${top.excerpt}\n\nاگر منظورت همین است، روی منبع بازش کن و بخوان؛ من چیزی بیرون از محتوای کدنوا به آن اضافه نمی‌کنم.`,
      matchedSource: "retrieval",
      sources: grounding.sources,
      confidence: top.score,
    };
  }

  // 4) Generic, honest fallback — guide debugging instead of fabricating.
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
      const found = findConcept(message);
      const t = found ? explainConcept(found.concept.id) : null;
      if (!found || !t) {
        return { text: "برای این موضوع توضیح کتابخانه‌ای ندارم؛ عنوان دقیق‌تری بده یا بخشی از درس را بفرست." };
      }
      const sources: NovaSource[] = [{ kind: "concept", title: found.concept.title, href: "/nova", score: found.exact ? 0.95 : 0.7 }];
      return { text: t, structured: { sources, confidence: sources[0].score } };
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
    case "levels": {
      const r = explainAtLevels(message, ctx);
      if (!r) {
        return { text: "برای این موضوع توضیح سه‌سطحی آماده‌ای ندارم؛ موضوع دقیق‌تر یا عنوان درس را بفرست تا از محتوای خود درس بسازم." };
      }
      return { text: r.text, structured: r };
    }
    case "search": {
      const r = searchCatalog(message);
      return { text: r.text, structured: r };
    }
    default:
      return { text: "اقدام نامشخص در Nova Tutor." };
  }
}
