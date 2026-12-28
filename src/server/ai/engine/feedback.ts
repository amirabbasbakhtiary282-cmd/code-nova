// Feedback AI — categorize, gauge sentiment, cluster, and de-identify user
// feedback. Pure, deterministic, and conservative. Sensitive data (emails,
// phones, keys) is masked BEFORE any processing so downstream models/humans
// never see PII. No management decision is ever auto-made from this output.
import { redactSecrets } from "@/server/ai/guard";
import { overlapScore, tokenize } from "@/server/ai/util";

export type FeedbackCategory =
  | "bug"
  | "content"
  | "ux"
  | "performance"
  | "feature-request"
  | "praise"
  | "account"
  | "other";

export type Sentiment = "positive" | "negative" | "neutral";

const CATEGORY_KEYWORDS: Record<FeedbackCategory, string[]> = {
  bug: ["خطا", "ارور", "crash", "باگ", "کرش", "باز نمی‌شه", "کار نمی‌کنه", "نقص", "اشکال", "exception", "خطای"],
  content: ["محتوا", "درس", "آموزش", "اشتباه علمی", "غلط", "توضیح", "مثال", "content", "lesson"],
  ux: ["طراحی", "رابط", "دکمه", "منو", "ظاهر", "ui", "ux", "چیدمان", "انیمیشن", "فونت"],
  performance: ["کند", "سرعت", "هنگ", "lag", "slow", "زمان‌بر", "بافت", "مکث"],
  "feature-request": ["پیشنهاد", "ویژگی", "اضافه", "feature", "امکان", "بشه", "ای کاش", "درخواست"],
  praise: ["عالی", "ممنون", "خوب", "great", "thanks", "تشکر", "دوست دارم", "عالیه", "احسنت"],
  account: ["حساب", "ورود", "رمز", "اکانت", "login", "logout", "ایمیل", "تأیید"],
  other: [],
};

const POSITIVE_WORDS = ["عالی", "خوب", "ممنون", "تشکر", "دوست", "احسنت", "great", "thanks", "love", "perfect", "thanks"];
const NEGATIVE_WORDS = ["بد", "خطا", "کند", "کار نمی‌کنه", "ناراضی", "مشکل", "bug", "crash", "اور", "غلط", "اشتباه", "ضعیف"];

export function categorize(text: string): FeedbackCategory {
  const tokens = tokenize(text);
  let best: FeedbackCategory = "other";
  let bestScore = 0;
  for (const [cat, keys] of Object.entries(CATEGORY_KEYWORDS) as Array<[FeedbackCategory, string[]]>) {
    if (cat === "other") continue;
    const score = keys.reduce((acc, k) => acc + overlapScore(tokens, tokenize(k)), 0);
    if (score > bestScore) {
      bestScore = score;
      best = cat;
    }
  }
  return best;
}

export function sentiment(text: string): Sentiment {
  const tokens = tokenize(text);
  const pos = POSITIVE_WORDS.reduce((a, w) => a + overlapScore(tokens, tokenize(w)), 0);
  const neg = NEGATIVE_WORDS.reduce((a, w) => a + overlapScore(tokens, tokenize(w)), 0);
  if (pos > neg) return "positive";
  if (neg > pos) return "negative";
  return "neutral";
}

/** Mask emails/phones/keys before storing or sending feedback anywhere. */
export function maskSensitive(text: string): string {
  return redactSecrets(text);
}

export interface FeedbackCluster {
  category: FeedbackCategory;
  count: number;
  /** Top recurring terms within the cluster. */
  commonTerms: string[];
  sampleIds: string[];
}

export function clusterFeedback(
  items: Array<{ id: string; text: string }>,
): FeedbackCluster[] {
  const byCat = new Map<FeedbackCategory, Array<{ id: string; tokens: string[] }>>();
  for (const item of items) {
    const cat = categorize(item.text);
    const arr = byCat.get(cat) ?? [];
    arr.push({ id: item.id, tokens: tokenize(item.text) });
    byCat.set(cat, arr);
  }
  const clusters: FeedbackCluster[] = [];
  for (const [category, arr] of byCat) {
    const freq = new Map<string, number>();
    for (const a of arr) for (const t of a.tokens) freq.set(t, (freq.get(t) ?? 0) + 1);
    const commonTerms = [...freq.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([t]) => t);
    clusters.push({ category, count: arr.length, commonTerms, sampleIds: arr.map((a) => a.id).slice(0, 5) });
  }
  return clusters.sort((a, b) => b.count - a.count);
}

/**
 * Translate content-related clusters into actionable, honest recommendations.
 * Never auto-hides or auto-publishes: the output is a suggestion for humans.
 */
export function suggestContentImprovements(clusters: FeedbackCluster[]): string[] {
  const out: string[] = [];
  for (const c of clusters) {
    if (c.category === "content" && c.count >= 2) {
      out.push(`بازبینی محتوای آموزشی پیرامون «${c.commonTerms.slice(0, 3).join("، ")}» — ${c.count} گزارش مرتبط.`);
    }
    if (c.category === "bug" && c.count >= 2) {
      out.push(`بررسی فنی خطاهای گزارش‌شده در «${c.commonTerms.slice(0, 3).join("، ")}» — ${c.count} گزارش.`);
    }
  }
  if (out.length === 0) out.push("خوشبختانه خوشهٔ تکرارشدهٔ قابل‌توجهی یافت نشد.");
  return out;
}

export function runFeedbackEngine(action: string, message: string): { text: string; structured?: unknown } {
  switch (action) {
    case "categorize": {
      const cat = categorize(message);
      return { text: `دسته‌بندی: ${cat} — احساسات: ${sentiment(message)}`, structured: { category: cat, sentiment: sentiment(message) } };
    }
    case "sentiment":
      return { text: `احساسات: ${sentiment(message)}` };
    case "cluster":
      return { text: "برای خوشه‌بندی، آرایه‌ای از گزارش‌ها ({id, text}) ارسال کن." };
    default:
      return { text: "اقدام نامشخص در Feedback AI." };
  }
}
