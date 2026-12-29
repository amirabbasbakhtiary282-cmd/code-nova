// Nova Code — internal rule-based code assistant.
//
// Pure, deterministic functions over the learner's code + a curated knowledge
// base. No network, no model. Every finding is traceable to a heuristic so the
// output is honest: it flags what it can see, and says so when it cannot.
import {
  CODE_SAMPLES,
  CONCEPTS,
  ERROR_PATTERNS,
  ALGORITHMS,
} from "@/server/ai/knowledge";
import type { NovaLessonContext } from "@/server/ai/types";

export interface CodeFinding {
  severity: "info" | "warning" | "critical";
  message: string;
  suggestion?: string;
  line?: number;
}

export interface CodeExplanation {
  summary: string;
  constructs: string[];
  notes: string[];
}

function detectLanguage(code: string, hint?: string): string {
  if (hint === "python" && /def |print\(|import /.test(code)) return "python";
  if (hint === "typescript" || hint === "javascript") return hint;
  if (/^\s*(def |import |print\()/m.test(code)) return "python";
  if (/:\s*string\b|interface |type\s+\w+\s*=/.test(code)) return "typescript";
  return "javascript";
}

const CONSTRUCT_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /function\s+\w+|const\s+\w+\s*=\s*\([^)]*\)\s*=>/, label: "تعریف تابع" },
  { re: /=>/, label: "تابع فاقد‌نام (arrow)" },
  { re: /async\s+function|async\s*\(|\bawait\b/, label: "برنامه‌نویسی غیرهمزمان (async/await)" },
  { re: /\b(for|while)\s*\(/, label: "حلقه" },
  { re: /\b(if|else\s+if|switch)\b/, label: "شرط" },
  { re: /(let|const|var)\s+\w+\s*=/, label: "تعریف متغیر" },
  { re: /class\s+\w+/, label: "تعریف کلاس" },
  { re: /document\.(querySelector|getElementById)|addEventListener/, label: "دستکاری DOM" },
  { re: /\bfetch\b|XMLHttpRequest/, label: "درخواست شبکه" },
  { re: /\b(map|filter|reduce|forEach)\s*\(/, label: "متد آرایهٔ تابعی" },
  { re: /try\s*\{|catch\s*\(/, label: "مدیریت خطا (try/catch)" },
];

export function explainCode(code: string, hint?: string): CodeExplanation {
  const lang = detectLanguage(code, hint);
  const constructs = CONSTRUCT_PATTERNS.filter((p) => p.re.test(code)).map((p) => p.label);
  const notes: string[] = [];
  if (lang === "python") {
    notes.push("کد پایتون است؛ تورفتگی (indentation) بخشی از نحو آن است.");
  } else if (lang === "javascript" || lang === "typescript") {
    notes.push("کد جاوا‌اسکریپت/تایپ‌اسکریپت است؛ اجرا تک‌رشته‌ای و رویدادمحور است.");
  }
  if (!/try\s*\{|catch\s*\(/.test(code) && /fetch|JSON\.parse/.test(code)) {
    notes.push("عملیاتی انجام می‌شود که ممکن است خطا دهد؛ پوشش آن با try/catch توصیه می‌شود.");
  }
  const summary =
    constructs.length > 0
      ? `این قطعه شامل ${constructs.join("، ")} است.`
      : "ساختار خاصی شناسایی نشد؛ احتمالاً کد کوتاه یا خارج از الگوهای رایج است.";
  return { summary, constructs, notes };
}

export interface ErrorAnalysis {
  matched: boolean;
  title: string;
  cause: string;
  fix: string;
  example?: { language: string; code: string };
}

export function analyzeError(errorMessage: string, languageHint?: string): ErrorAnalysis {
  const lang = languageHint && languageHint !== "fa" && languageHint !== "en" ? languageHint : undefined;
  for (const pattern of ERROR_PATTERNS) {
    const langOk = pattern.languages.includes("*") || !lang || pattern.languages.includes(lang);
    if (!langOk) continue;
    const hit = pattern.regex ? new RegExp(pattern.match).test(errorMessage) : errorMessage.includes(pattern.match);
    if (pattern.match === "" || hit) {
      return {
        matched: pattern.match !== "",
        title: pattern.title,
        cause: pattern.cause,
        fix: pattern.fix,
        example: pattern.example,
      };
    }
  }
  const fallback = ERROR_PATTERNS[ERROR_PATTERNS.length - 1];
  return { matched: false, title: fallback.title, cause: fallback.cause, fix: fallback.fix };
}

export function reviewCode(code: string, hint?: string): CodeFinding[] {
  const lang = detectLanguage(code, hint);
  const findings: CodeFinding[] = [];
  const lines = code.split("\n");

  if (/\beval\s*\(/.test(code)) {
    findings.push({
      severity: "critical",
      message: "استفاده از eval() خطر امنیتی جدی دارد (اجرای کد دلخواه).",
      suggestion: "به‌جای eval از JSON.parse یا پردازشگر ایمن استفاده کنید.",
    });
  }
  if (/\bvar\s+/.test(code)) {
    findings.push({
      severity: "warning",
      message: "استفاده از var به‌جای let/const باعث رفتار غیرمنتظرهٔ hoisting می‌شود.",
      suggestion: "از const (پیش‌فرض) و let فقط در صورت نیاز به تغییر استفاده کنید.",
    });
  }
  // NOTE: \b never matches before "=", so loose-equality detection must
  // look at the preceding character explicitly (space, "(" or a word char).
  const hasLooseEq = /(^|[^=!<>])==(?!=)/.test(code) || /\w==(?!=)/.test(code);
  if (hasLooseEq && !/===/.test(code)) {
    findings.push({
      severity: "warning",
      message: "استفاده از == اجبار نوع انجام می‌دهد که باگ‌زا است.",
      suggestion: "از === (مقایسهٔ دقیق بدون تبدیل نوع) استفاده کنید.",
    });
  }
  // fetch without status check
  if (/\bawait\s+fetch\(/.test(code) && !/res\.ok|response\.ok|\.ok\s*\)/.test(code)) {
    findings.push({
      severity: "warning",
      message: "درخواست fetch بررسی وضعیت (res.ok) ندارد؛ پاسخ‌های خطا هم resolve می‌شوند.",
      suggestion: "بعد از fetch وضعیت را چک کنید: if (!res.ok) throw new Error(...).",
    });
  }
  // SQL built via string concatenation -> injection risk
  if (/(\bWHERE\b|\bSELECT\b)[^\n]*\+/.test(code) || /`[^`]*SELECT[^`]*\$\{/.test(code)) {
    findings.push({
      severity: "critical",
      message: "ساختن کوئری SQL با رشتهٔ الحاقی/الگو ریسک تزریق SQL دارد.",
      suggestion: "از پارامترهای آماده (prepared statements) استفاده کنید.",
    });
  }
  // promise without await
  const promiseCalls = code.match(/\b(fetch|axios|\w+\.find|\w+\.map)\s*\(/g) || [];
  if (promiseCalls.some((c) => /fetch|axios/.test(c)) && !/\bawait\b/.test(code) && !/\.then\(/.test(code)) {
    findings.push({
      severity: "warning",
      message: "فراخوانی نوید (Promise) بدون await یا .then؛ نتیجه قبل از آماده‌شدن مصرف می‌شود.",
      suggestion: "تابع را async کنید و از await استفاده کنید.",
    });
  }
  // long functions
  const maxLines = 60;
  if (lines.length > maxLines) {
    findings.push({
      severity: "info",
      message: `تابع/فایل با ${lines.length} خط نسبتاً طولانی است.`,
      suggestion: "آن را به توابع کوچک‌تر با مسئولیت واحد تقسیم کنید (SRP).",
    });
  }
  // console.log left in
  if (/console\.(log|debug)\(/.test(code)) {
    findings.push({
      severity: "info",
      message: "دستورات console.log در کد نهایی باقی مانده‌اند.",
      suggestion: "برای اشکال‌زدایی مفیدند اما در تحویل نهایی حذف یا به لاگر مناسب منتقل کنید.",
    });
  }
  // nested loops over same collection -> O(n^2)
  if (/for\s*\([^)]*\)\s*\{[^}]*for\s*\(/.test(code)) {
    findings.push({
      severity: "info",
      message: "حلقهٔ تودرتو شناسایی شد؛ پیچیدگی زمانی ممکن است O(n²) شود.",
      suggestion: "با HashSet/Map یا پیش‌پردازش، جستجو را به O(1) یا O(n) برسانید.",
    });
  }
  if (findings.length === 0) {
    findings.push({ severity: "info", message: "مورد بحرانی یا اخطار مشهودی یافت نشد. کد از نظر الگوهای رایج تمیز به‌نظر می‌رسد." });
  }
  return findings;
}

export function optimizeCode(code: string, hint?: string): CodeFinding[] {
  const findings = reviewCode(code, hint).filter((f) => f.severity !== "info");
  const extra: CodeFinding[] = [];
  // repeated .find/.indexOf inside a loop
  if (/\bfor\s*\([^)]*\)\s*\{[^}]*\.(find|indexOf|includes)\s*\(/.test(code)) {
    extra.push({
      severity: "warning",
      message: "فراخوانی جستجو (find/indexOf) درون حلقه → O(n²).",
      suggestion: "جستجو را قبل از حلقه انجام دهید یا به Map تبدیل کنید.",
    });
  }
  if (/\.map\(\s*\([^)]*\)\s*=>\s*[^]*\.map\(/.test(code)) {
    extra.push({
      severity: "info",
      message: "نقشهٔ (map) تودرتو باعث ایجاد آرایهٔ تودرتو می‌شود.",
      suggestion: "با flatMap یا ترکیب یکبارهٔ منطق، شمارش را کاهش دهید.",
    });
  }
  return [...findings, ...extra];
}

export function generateExample(topic: string): { language: string; code: string; caption: string } | null {
  const key = topic.trim().toLowerCase();
  if (CODE_SAMPLES[key]) return CODE_SAMPLES[key];
  const concept = CONCEPTS.find(
    (c) => c.id === key || c.aliases.some((a) => a.toLowerCase() === key) || c.title.includes(topic),
  );
  if (concept?.example) {
    return { language: concept.example.language, code: concept.example.code, caption: concept.title };
  }
  return null;
}

export function explainAlgorithm(name: string): { title: string; explanation: string; complexity?: string } | null {
  const key = name.trim().toLowerCase();
  const entry = ALGORITHMS.find(
    (a) => a.id === key || a.aliases.some((al) => al.toLowerCase() === key) || a.title.includes(name),
  );
  if (!entry) return null;
  return { title: entry.title, explanation: entry.explanation, complexity: entry.complexity };
}

export interface ComplexityReport {
  totalLines: number;
  nonEmptyLines: number;
  maxLineLength: number;
  averageLineLength: number;
  /** Deepest bracket (braces) or indentation (Python) nesting, 0-based levels. */
  maxNestingDepth: number;
  /** 1 + decisions(if/for/while/case/catch/&&/||/ternary) — a transparent proxy. */
  cyclomaticProxy: number;
  decisionCount: number;
  longLines: number;
  /** 0..100, starts at 100 and subtracts published penalties (see notes). */
  readabilityScore: number;
  band: "خوانا" | "قابل قبول" | "نیازمند بهبود" | "پیچیده";
  notes: string[];
}

/**
 * Deterministic complexity/readability metrics. Every number is a simple,
 * inspectable count over the submitted text — no model, no execution. The
 * readability score is a penalty ledger (each deduction is listed in notes)
 * so the learner can see exactly why the score is what it is.
 */
export function analyzeComplexity(code: string, hint?: string): ComplexityReport {
  const lang = detectLanguage(code, hint);
  const lines = code.split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const lengths = nonEmpty.map((l) => l.length);
  const maxLineLength = lengths.length ? Math.max(...lengths) : 0;
  const averageLineLength = lengths.length ? Math.round((lengths.reduce((a, b) => a + b, 0) / lengths.length) * 10) / 10 : 0;
  const longLines = lengths.filter((l) => l > 120).length;

  // Nesting: brace depth for C-family, 4-space indent levels for Python.
  let maxNestingDepth = 0;
  if (lang === "python") {
    for (const line of nonEmpty) {
      const indent = line.length - line.replace(/^ +/, "").length;
      maxNestingDepth = Math.max(maxNestingDepth, Math.floor(indent / 4));
    }
  } else {
    let depth = 0;
    for (const ch of code) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth = Math.max(0, depth - 1);
      maxNestingDepth = Math.max(maxNestingDepth, depth);
    }
  }

  const decisionCount =
    (code.match(/\b(if|else\s+if|for|while|case|catch)\b/g)?.length ?? 0) +
    (code.match(/&&|\|\|/g)?.length ?? 0) +
    (code.match(/\?\s*[^:?\n]+:/g)?.length ?? 0);
  const cyclomaticProxy = 1 + decisionCount;

  let score = 100;
  const notes: string[] = [];
  const penalize = (points: number, note: string) => {
    score -= points;
    notes.push(`${note} (−${points})`);
  };
  if (longLines > 0) penalize(Math.min(20, longLines * 2), `${longLines} خط با بیش از ۱۲۰ نویسه`);
  if (maxNestingDepth > 3) penalize(Math.min(20, (maxNestingDepth - 3) * 5), `عمق تودرتویی ${maxNestingDepth} لایه`);
  if (cyclomaticProxy > 10) penalize(Math.min(30, (cyclomaticProxy - 10) * 2), `شاخص تصمیم‌های پیچیده ${cyclomaticProxy} (بیش از ۱۰)`);
  if (nonEmpty.length > 200) penalize(10, `بیش از ۲۰۰ خط مؤثر (${nonEmpty.length} خط) — تقسیم به بخش‌های کوچک‌تر`);
  if (averageLineLength > 100) penalize(10, `میانگین طول خط ${averageLineLength} نویسه`);
  if (notes.length === 0) notes.push("جریمهٔ خوانایی‌ای اعمال نشد؛ طول خطوط، تودرتویی و تصمیم‌ها در بازهٔ سالم‌اند.");
  const readabilityScore = Math.max(0, Math.min(100, score));
  const band: ComplexityReport["band"] =
    readabilityScore >= 80 ? "خوانا" : readabilityScore >= 60 ? "قابل قبول" : readabilityScore >= 40 ? "نیازمند بهبود" : "پیچیده";

  return {
    totalLines: lines.length,
    nonEmptyLines: nonEmpty.length,
    maxLineLength,
    averageLineLength,
    maxNestingDepth,
    cyclomaticProxy,
    decisionCount,
    longLines,
    readabilityScore,
    band,
    notes,
  };
}

/** Entry used by the capability router. */
export function runCodeEngine(
  action: string,
  message: string,
  ctx?: NovaLessonContext & { code?: string; errorMessage?: string; language?: string },
): { text: string; structured?: unknown } {
  const code = ctx?.code ?? message;
  const lang = ctx?.language && ctx.language !== "fa" && ctx.language !== "en" ? ctx.language : undefined;
  switch (action) {
    case "explain": {
      const ex = explainCode(code, lang);
      return {
        text: `${ex.summary}\n${ex.notes.map((n) => `• ${n}`).join("\n")}`,
        structured: ex,
      };
    }
    case "analyzeError": {
      const a = analyzeError(ctx?.errorMessage ?? message, lang);
      return {
        text: `تشخیص: ${a.title}\nعلت: ${a.cause}\nراه‌حل: ${a.fix}`,
        structured: a,
      };
    }
    case "review": {
      const f = reviewCode(code, lang);
      return {
        text: f.map((x) => `[${x.severity}] ${x.message}${x.suggestion ? ` → ${x.suggestion}` : ""}`).join("\n"),
        structured: f,
      };
    }
    case "optimize": {
      const f = optimizeCode(code, lang);
      return {
        text: f.length
          ? f.map((x) => `[${x.severity}] ${x.message}${x.suggestion ? ` → ${x.suggestion}` : ""}`).join("\n")
          : "مورد بهینه‌سازی مشهودی یافت نشد.",
        structured: f,
      };
    }
    case "example": {
      const ex = generateExample(message);
      return {
        text: ex ? `مثال (${ex.language}):\n${ex.code}\n${ex.caption}` : "برای این موضوع مثال آماده‌ای ندارم؛ بخشی از درس را بفرستید تا روی آن مثال بسازم.",
        structured: ex,
      };
    }
    case "complexity": {
      const r = analyzeComplexity(code, lang);
      return {
        text:
          `پیچیدگی کد (${lang}): ${r.nonEmptyLines} خط مؤثر، عمق تودرتویی ${r.maxNestingDepth}، ` +
          `شاخص تصمیم ${r.cyclomaticProxy}، طولانی‌ترین خط ${r.maxLineLength} نویسه.\n` +
          `امتیاز خوانایی: ${r.readabilityScore}/۱۰۰ (${r.band})\n` +
          r.notes.map((n) => `• ${n}`).join("\n"),
        structured: r,
      };
    }
    case "algorithm": {
      const a = explainAlgorithm(message);
      return {
        text: a ? `${a.title}: ${a.explanation}${a.complexity ? ` (پیچیدگی: ${a.complexity})` : ""}` : "الگوریتمی با این نام در پایگاه دانش من نیست.",
        structured: a,
      };
    }
    default:
      return { text: "اقدام نامشخص در Nova Code." };
  }
}
