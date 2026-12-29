// Nova AI — capability router. Maps an intent to the correct internal engine.
//
// `runtime` carries server-gathered data (real progress, quiz attempts, learning
// profile) that path/insights engines need. It is ALWAYS supplied by the
// server-side service — never by the client — so recommendations stay grounded
// in authoritative data, not anything the browser claims.
import { capabilityForIntent, type NovaIntent, type NovaLessonContext } from "@/server/ai/types";
import { runTutorEngine } from "@/server/ai/engine/tutor";
import { runCodeEngine } from "@/server/ai/engine/code";
import { runPathEngine, type PathInput } from "@/server/ai/engine/path";
import {
  explainAnswer,
  generateQuestion,
  generateQuestionFromConcept,
  runQuizEngine,
  type GeneratedQuestion,
} from "@/server/ai/engine/quiz";
import { runInsightsEngine } from "@/server/ai/engine/insights";
import { runFeedbackEngine } from "@/server/ai/engine/feedback";
import { analyzeProgress, type InsightsInput } from "@/server/ai/engine/insights";
import { detectWeakTopics } from "@/server/ai/engine/path";
import type { AttemptSummary } from "@/server/ai/engine/quiz";

export interface NovaRuntime {
  pathInput?: PathInput;
  insightsInput?: InsightsInput;
  attempts?: AttemptSummary[];
}

export interface RoutedResult {
  capability: ReturnType<typeof capabilityForIntent>;
  text: string;
  structured?: unknown;
}

export function routeNovaIntent(intent: NovaIntent, message: string, ctx?: NovaLessonContext, runtime?: NovaRuntime): RoutedResult {
  const capability = capabilityForIntent(intent);
  const [cap, action] = intent.split(".");

  switch (cap) {
    case "tutor":
      return { capability, ...runTutorEngine(action, message, ctx) };
    case "code":
      return { capability, ...runCodeEngine(action, message, ctx as NovaLessonContext & { code?: string; errorMessage?: string; language?: string }) };
    case "quiz": {
      if (action === "explain") {
        const q = (ctx as unknown as { quizQuestion?: unknown; selectedOptionId?: string } | undefined);
        const clientQuestion = q?.quizQuestion as GeneratedQuestion | undefined;
        const selectedOptionId = q?.selectedOptionId;
        if (!clientQuestion?.question || !selectedOptionId) {
          return { capability, text: "برای توضیح پاسخ، ابتدا یک سؤال تمرینی بساز و یک گزینه انتخاب کن." };
        }
        // Never trust correct-flags returned by the client: regenerate the
        // question deterministically from server-side sources and only
        // explain when it matches the question the learner actually saw.
        const regenerated =
          generateQuestionFromConcept(clientQuestion.sourceTopic ?? "") ?? generateQuestion(ctx ?? {});
        if (!regenerated || regenerated.question !== clientQuestion.question) {
          return {
            capability,
            text: "این سؤال دیگر قابل بازتولید نیست (محتوای درس تغییر کرده است)؛ یک سؤال تمرینی تازه بساز.",
          };
        }
        return { capability, text: explainAnswer(regenerated, selectedOptionId) };
      }
      if (action === "mistakes" || action === "review") {
        const weak = detectWeakTopics(runtime?.attempts, []);
        if (action === "mistakes") {
          return { capability, text: weak.length ? `اشتباهات تکرارشده: ${weak.join("، ")}` : "اشتباه تکرارشده‌ای در آزمون‌های ثبت‌شده‌ات نیست (یا هنوز آزمونی نداده‌ای).", structured: weak };
        }
        return { capability, text: weak.length ? `برای بهبود، اول این موضوعات را مرور کن: ${weak.join("، ")}.` : "عملکرد آزمون‌ها خوب است؛ دادهٔ ضعیفی ثبت نشده است.", structured: weak };
      }
      return { capability, ...runQuizEngine(action, message, ctx) };
    }
    case "feedback":
      return { capability, ...runFeedbackEngine(action, message) };
    case "path": {
      if (action === "next") return { capability, ...runPathEngine("next", message, runtime?.pathInput) };
      if (action === "project") return { capability, ...runPathEngine("project", message, runtime?.pathInput) };
      if (action === "exercise") {
        const input = runtime?.pathInput;
        const weak = detectWeakTopics(runtime?.attempts, []);
        if (input?.inProgressCourseSlug) {
          return { capability, text: `تمرین بعدی: در دورهٔ «${input.inProgressCourseSlug}» ادامه بده و تمرین‌هایش را حل کن.${weak.length ? ` تمرکز ویژه روی: ${weak.slice(0, 3).join("، ")}` : ""}` };
        }
        if (weak.length) {
          return { capability, text: `تمرین پیشنهادی: برای موضوعات ضعیف (${weak.slice(0, 3).join("، ")}) یک تمرین کوچک بنویس و اجرا کن.` };
        }
        const next = runPathEngine("next", message, input);
        return { capability, text: `ابتدا قدم بعدی را بردار، بعد تمرینش را انجام بده.
${next.text}` };
      }
      if (action === "weak") {
        const w = detectWeakTopics(runtime?.attempts, []);
        return { capability, text: w.length ? `موضوعات نیازمند تمرین: ${w.join("، ")}` : "دادهٔ کافی برای تشخیص موضوع ضعیف وجود ندارد.", structured: w };
      }
      return { capability, text: "اقدام نامشخص در Nova Path." };
    }
    case "insights": {
      if (action === "analyze") {
        const report = analyzeProgress(runtime?.insightsInput);
        return { capability, text: formatInsights(report), structured: report };
      }
      return { capability, ...runInsightsEngine(action, message) };
    }
    default:
      return { capability: null, text: "قابلیت نامشخص در Nova AI." };
  }
}

function formatInsights(r: ReturnType<typeof analyzeProgress>): string {
  const lines: string[] = [];
  lines.push(r.completionPercent !== null ? `تکمیل درس‌ها: ${r.completionPercent}%` : "تکمیل درس‌ها: (داده ناکافی)");
  lines.push(`رشتهٔ فعلی: ${r.currentStreak} روز (طولانی‌ترین: ${r.longestStreak})`);
  if (r.quizzesPassed !== null) lines.push(`موفقیت آزمون‌ها: ${r.quizzesPassed}%`);
  lines.push(`تکمیل‌های ۱۴ روز اخیر: ${r.recentCompletions}`);
  if (r.weakTopics.length) lines.push(`موضوعات ضعیف: ${r.weakTopics.join("، ")}`);
  if (r.strongTopics.length) lines.push(`موضوعات قوی: ${r.strongTopics.join("، ")}`);
  if (r.topicMastery.length) {
    lines.push(
      `تخمین تسلط (فرمول: نرخ صحت × کفایت شواهد): ${r.topicMastery
        .slice(0, 5)
        .map((m) => `«${m.topic}» ${m.mastery}٪ (شواهد ${m.evidence}، ${m.attempts} پاسخ)`)
        .join("، ")}`,
    );
  }
  lines.push(`گام بعدی: ${r.nextAction}`);
  if (r.warnings.length) lines.push(`توجه: ${r.warnings.join(" ")}`);
  return lines.join("\n");
}
