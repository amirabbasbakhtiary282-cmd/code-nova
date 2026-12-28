// Shared text helpers for the internal engines (pure, no framework deps).

/** Fold Persian/Arabic variants + digits, lowercase, collapse whitespace. */
export function normalizeFa(input: string): string {
  return input
    .replace(/‌/g, " ")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[آأإ]/g, "ا")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Split into meaningful tokens (words ≥ 2 chars after normalization). */
export function tokenize(input: string): string[] {
  return normalizeFa(input)
    .split(/[\s.,;:!?(){}[\]"""''`]/)
    .filter((t) => t.length >= 2);
}

/** Jaccard-ish overlap score between two token sets (0..1). */
export function overlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  const inter = a.filter((t) => setB.has(t)).length;
  return inter / Math.sqrt(a.length * b.length);
}

/** Approximate token count (~4 chars per token, honest heuristic for internal engine). */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}
