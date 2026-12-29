// Global search service — PostgreSQL FTS with Persian normalization.
//
// The DB owns the FTS indexes and the normalize_search_text() function
// (migration drizzle-pg/0006_learning.sql). This service owns: the TS mirror
// of that normalization (used for query hygiene and unit tests), the curated
// learning-path matching (paths are a code registry, not a table), grouping
// and result limits. Everything is read-only and public-data-only.
import { getRepositories } from "@/server/repositories";
import type { SearchGroup, SearchHit, SearchResultType } from "@/server/repositories";
import { LEARNING_PATHS } from "@/server/services/learning-paths";
import { listPublicExercises } from "@/server/services/content-catalog";
import { exerciseHrefFor, type LessonExerciseItem } from "@/content/courses";

/**
 * TS mirror of the SQL normalize_search_text() — keep in sync.
 * Folds Persian/Arabic variants, strips diacritics/tatwil, ZWNJ → space,
 * digits → ASCII, collapses whitespace, lowercases Latin.
 */
export function normalizeSearchText(input: string): string {
  return input
    .replace(/‌/g, " ") // ZWNJ → space
    .replace(/[ً-ٰٟـ]/g, "") // Arabic diacritics + superscript alef + tatwil
    .replace(/ي|ى/g, "ی") // Arabic Yeh / Alef Maksura → Persian Yeh
    .replace(/ك/g, "ک") // Arabic Kaf → Persian Keheh
    .replace(/[آأإ]/g, "ا") // Alef forms → plain Alef
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))) // Persian digits → ASCII
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))) // Arabic-Indic digits → ASCII
    .replace(/[​-‏‪-‮⁦-⁩﻿]/g, "") // zero-width / bidi control marks
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export const SEARCH_TYPES: Array<{ key: SearchResultType; label: string }> = [
  { key: "course", label: "دوره‌ها" },
  { key: "lesson", label: "درس‌ها" },
  { key: "path", label: "مسیرهای یادگیری" },
  { key: "project", label: "پروژه‌های پایانی" },
  { key: "post", label: "مقاله‌های وبلاگ" },
  { key: "user", label: "نویسندگان" },
];

export const MIN_QUERY_LENGTH = 2;
export const ALL_LIMIT_PER_TYPE = 4;
export const TYPE_LIMIT = 20;

function scorePath(pathTokens: string[], queryTokens: string[]): number {
  // deterministic: 2 points per query token found in the haystack + 1 for a prefix hit
  const hay = pathTokens.join(" ");
  let score = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) score += 2;
    else if (pathTokens.some((word) => word.startsWith(token))) score += 1;
  }
  return score;
}

export function searchLearningPaths(rawQuery: string, limit: number): SearchGroup {
  const q = normalizeSearchText(rawQuery);
  const tokens = q.split(" ").filter((t) => t.length > 0);
  if (tokens.length === 0) return { type: "path", total: 0, hits: [] };

  const scored = LEARNING_PATHS.map((path) => {
    const haystack = normalizeSearchText(`${path.title} ${path.summary} ${path.outcome}`);
    return { path, score: scorePath(haystack.split(" "), tokens) };
  }).filter((item) => item.score > 0);

  const hits: SearchHit[] = scored
    .sort((a, b) => b.score - a.score || a.path.courseSlugs.length - b.path.courseSlugs.length)
    .slice(0, limit)
    .map(({ path, score }) => ({
      type: "path" as const,
      title: path.title,
      subtitle: path.summary,
      url: `/path#${path.slug}`,
      score,
    }));

  return { type: "path", total: scored.length, hits };
}

/**
 * Exercise search over the published content catalog. Exercises are typed
 * content (lessons' exercise pairs projected through the content catalog),
 * so they are scored here with the same Persian normalization instead of
 * forcing a second FTS table. Title matches weigh triple; only published
 * exercises (the catalog projection) are ever passed in.
 */
export function searchCatalogExercises(rawQuery: string, exercises: readonly LessonExerciseItem[], limit: number): SearchGroup {
  const q = normalizeSearchText(rawQuery);
  const tokens = q.split(" ").filter((t) => t.length > 0);
  if (tokens.length === 0) return { type: "exercise", total: 0, hits: [] };

  const scored = exercises
    .map((exercise) => {
      const titleTokens = normalizeSearchText(exercise.title).split(" ").filter(Boolean);
      const bodyTokens = normalizeSearchText(
        `${exercise.description} ${exercise.courseSlug} ${exercise.lessonSlug} ${exercise.language} ${exercise.expectedHint}`,
      ).split(" ").filter(Boolean);
      const score = scorePath(titleTokens, tokens) * 3 + scorePath(bodyTokens, tokens);
      return { exercise, score };
    })
    .filter((item) => item.score > 0);

  const hits: SearchHit[] = scored
    .sort((a, b) => b.score - a.score || a.exercise.title.localeCompare(b.exercise.title, "fa"))
    .slice(0, limit)
    .map(({ exercise, score }) => ({
      type: "exercise" as const,
      title: exercise.title,
      subtitle: `${exercise.difficulty === "easy" ? "تمرین آسان" : "تمرین چالشی"}${exercise.runnerAvailable ? " · قابل اجرا در آزمایشگاه کد" : " · همراه با راهنما در درس"}`,
      url: exerciseHrefFor(exercise),
      score,
    }));

  return { type: "exercise", total: scored.length, hits };
}

export interface GlobalSearchResult {
  query: string;
  groups: SearchGroup[];
  totalHits: number;
}

/**
 * Search everything public. `type = "all"` returns up to ALL_LIMIT_PER_TYPE per
 * group with real totals; a specific type returns up to TYPE_LIMIT. Query
 * shorter than MIN_QUERY_LENGTH returns an empty result set.
 */
export async function searchGlobal(rawQuery: string, type: SearchResultType | "all" = "all"): Promise<GlobalSearchResult> {
  const query = normalizeSearchText(rawQuery);
  if (query.length < MIN_QUERY_LENGTH) return { query, groups: [], totalHits: 0 };

  const wanted: SearchResultType[] = type === "all" ? ["course", "lesson", "exercise", "path", "project", "post", "user"] : [type];
  const groups: SearchGroup[] = [];

  for (const wantedType of wanted) {
    const limit = type === "all" ? ALL_LIMIT_PER_TYPE : TYPE_LIMIT;
    if (wantedType === "path") {
      groups.push(searchLearningPaths(query, limit));
      continue;
    }
    const group = await getRepositories().search.searchGroup({ query, type: wantedType, limit });
    groups.push(group);
  }

  const totalHits = groups.reduce((sum, group) => sum + group.total, 0);
  return { query, groups, totalHits };
}
