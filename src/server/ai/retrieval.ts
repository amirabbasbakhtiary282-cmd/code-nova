// Nova AI — content retrieval over CodeNova's own catalog.
//
// A small, deterministic TF-IDF index built from the typed content files
// (courses/lessons/exercises), the curated concept library, and the editorial
// blog articles. It answers "where in CodeNova is this taught?" with scored,
// traceable sources — no embeddings, no external service, no invented facts.
// Scores are inspectable: term frequency saturated per document, weighted by
// inverse document frequency, with title/tag boosts. `confidence` is a
// monotone squash of the raw score, never a probability claim.
import { CONCEPTS } from "@/server/ai/knowledge";
import { normalizeFa, tokenize } from "@/server/ai/util";
import { courses } from "@/content/courses/courses";
import { exerciseHrefFor, getLessonsForCourse, lessonExercises } from "@/content/courses";
import { BLOG_ARTICLES, blogCategoryLabel } from "@/content/blog-articles";
import type { NovaSource } from "@/server/ai/types";

export type RetrievalKind = NovaSource["kind"];

export interface RetrievedDocument extends NovaSource {
  id: string;
  excerpt: string;
  /** Raw TF-IDF score before squash to [0,1]. */
  rawScore: number;
}

interface IndexedDocument {
  id: string;
  kind: RetrievalKind;
  title: string;
  href: string;
  text: string;
  titleTokens: string[];
  tagTokens: string[];
  termFreq: Map<string, number>;
}

const STOPWORDS = new Set([
  "را", "و", "به", "از", "در", "که", "این", "با", "است", "برای", "یک", "می", "شود", "را", "ها", "های", "دارد", "چه", "چرا", "چگونه", "کدام",
  "the", "a", "an", "is", "of", "to", "in", "for", "and", "or",
]);

function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => !STOPWORDS.has(t));
}

function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`[\]()|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function termFreq(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const t of tokens) freq.set(t, (freq.get(t) ?? 0) + 1);
  return freq;
}

function buildIndex(): { docs: IndexedDocument[]; idf: Map<string, number> } {
  const docs: IndexedDocument[] = [];
  const push = (doc: Omit<IndexedDocument, "termFreq" | "titleTokens" | "tagTokens"> & { tags?: string[] }) => {
    const textTokens = contentTokens(doc.text);
    docs.push({
      ...doc,
      titleTokens: contentTokens(doc.title),
      tagTokens: contentTokens((doc.tags ?? []).join(" ")),
      termFreq: termFreq(textTokens),
    });
  };

  for (const course of courses) {
    push({
      id: `course:${course.slug}`,
      kind: "course",
      title: course.title,
      href: `/courses/${course.slug}`,
      text: `${course.title} ${course.description}`,
      tags: [course.language, course.level],
    });
    for (const lesson of getLessonsForCourse(course.slug) ?? []) {
      const mistakesText = lesson.mistakes.map((m) => `${m.mistake} ${m.why} ${m.fix}`).join(" ");
      push({
        id: `lesson:${course.slug}/${lesson.slug}`,
        kind: "lesson",
        title: lesson.title,
        href: `/learn/${course.slug}/${lesson.slug}`,
        text: `${lesson.title} ${lesson.whyItMatters} ${stripMarkdown(lesson.content)} ${lesson.keyPoints.join(" ")} ${mistakesText} ${lesson.summary}`,
        tags: [course.title, lesson.prerequisites],
      });
    }
  }

  for (const exercise of lessonExercises) {
    push({
      id: `exercise:${exercise.slug}`,
      kind: "exercise",
      title: exercise.title,
      href: exerciseHrefFor(exercise),
      text: `${exercise.title} ${exercise.description} ${exercise.hint ?? ""} ${exercise.steps.join(" ")}`,
      tags: [exercise.language, exercise.courseSlug],
    });
  }

  for (const concept of CONCEPTS) {
    push({
      id: `concept:${concept.id}`,
      kind: "concept",
      title: concept.title,
      href: "/nova",
      text: `${concept.title} ${concept.summary} ${concept.commonMistakes.join(" ")} ${concept.example?.code ?? ""}`,
      tags: concept.aliases,
    });
  }

  for (const article of BLOG_ARTICLES) {
    push({
      id: `article:${article.slug}`,
      kind: "article",
      title: article.title,
      href: `/blog/${article.slug}`,
      text: `${article.title} ${article.excerpt} ${stripMarkdown(article.bodyMarkdown)}`,
      tags: [blogCategoryLabel(article.category), ...article.tags],
    });
  }

  // IDF over the whole corpus.
  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const term of doc.termFreq.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  const total = Math.max(1, docs.length);
  for (const [term, count] of df) {
    idf.set(term, Math.log(1 + total / (1 + count)));
  }
  return { docs, idf };
}

let cache: ReturnType<typeof buildIndex> | null = null;

export function getContentIndex(): ReturnType<typeof buildIndex> {
  if (!cache) cache = buildIndex();
  return cache;
}

/** Test seam: force a rebuild (e.g. after content changes in tests). */
export function resetContentIndexCache(): void {
  cache = null;
}

function makeExcerpt(text: string, queryTokens: string[]): string {
  const clean = stripMarkdown(text);
  const sentences = clean.split(/(?<=[.!؟?])\s+/).filter((s) => s.trim().length > 0);
  let best = "";
  let bestHits = -1;
  for (const sentence of sentences) {
    const tokens = new Set(contentTokens(sentence));
    const hits = queryTokens.filter((t) => tokens.has(t)).length;
    if (hits > bestHits) {
      bestHits = hits;
      best = sentence;
    }
  }
  const chosen = bestHits > 0 ? best : clean;
  return chosen.length > 220 ? `${chosen.slice(0, 217)}…` : chosen;
}

export interface SearchContentOptions {
  limit?: number;
  kinds?: RetrievalKind[];
  /** Minimum raw score; documents below are treated as "no match". */
  minScore?: number;
}

/**
 * Rank catalog documents for a Persian/English query.
 * Returns at most `limit` hits with score in [0,1] (squashed) plus the raw
 * TF-IDF score for transparency. Empty array = honestly no match.
 */
export function searchContent(query: string, options: SearchContentOptions = {}): RetrievedDocument[] {
  const limit = Math.min(10, Math.max(1, options.limit ?? 5));
  const minScore = options.minScore ?? 0.6;
  const queryTokens = [...new Set(contentTokens(query))];
  if (queryTokens.length === 0) return [];

  const { docs, idf } = getContentIndex();
  const scored: RetrievedDocument[] = [];

  for (const doc of docs) {
    if (options.kinds && !options.kinds.includes(doc.kind)) continue;
    let raw = 0;
    for (const term of queryTokens) {
      const weight = idf.get(term) ?? 1.5;
      const tf = doc.termFreq.get(term) ?? 0;
      if (tf > 0) raw += weight * (1 + Math.log(tf));
      if (doc.titleTokens.includes(term)) raw += weight * 2.5;
      if (doc.tagTokens.includes(term)) raw += weight * 1.5;
    }
    // Exact normalized title/alias phrase match is a strong signal.
    if (doc.titleTokens.length > 0 && queryTokens.some((t) => doc.titleTokens.includes(t)) && doc.titleTokens.length <= 4) {
      raw += 1.2;
    }
    if (raw < minScore) continue;
    scored.push({
      id: doc.id,
      kind: doc.kind,
      title: doc.title,
      href: doc.href,
      excerpt: makeExcerpt(doc.text, queryTokens),
      rawScore: Math.round(raw * 100) / 100,
      score: Math.round(Math.min(0.98, raw / (raw + 3)) * 100) / 100,
    });
  }

  return scored.sort((a, b) => b.rawScore - a.rawScore).slice(0, limit);
}

/** Sources/confidence pair ready for a NovaResponse. */
export function retrievalGrounding(query: string, limit = 4): { sources: NovaSource[]; confidence: number; results: RetrievedDocument[] } {
  const results = searchContent(query, { limit });
  return {
    results,
    sources: results.map((r) => ({ kind: r.kind, title: r.title, href: r.href, score: r.score })),
    confidence: results[0] ? results[0].score : 0,
  };
}

/** Normalize helper re-exported for callers that already tokenize. */
export { normalizeFa };
