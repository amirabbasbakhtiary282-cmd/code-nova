// PostgreSQL FTS implementation of global search.
//
// One parameterized query per entity type — backed by the expression GIN
// indexes created in migration drizzle-pg/0006_learning.sql. Document side of
// the index and query side both pass through normalize_search_text(), which
// folds Persian/Arabic letter forms, strips diacritics/tatwil, folds
// Persian/Arabic-Indic digits to ASCII, converts ZWNJ to space and lowercases
// Latin text. The 'simple' text-search config is used deliberately: Persian
// has no stemmer in PostgreSQL and token+rank matching is predictable.
//
// Only published, public entities are searchable: published courses, lessons
// in published courses, published blog posts, blog profiles (public author
// identities) and course final projects. Drafts/hidden content and account
// data (emails) are unreachable by construction.
import { sql } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import type { SearchGroup, SearchHit, SearchRepository, SearchResultType } from "./types";

interface RawHit {
  title: string;
  subtitle: string | null;
  url: string;
  score: number | string;
}

async function rawRows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const db = await getPgDb();
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows ?? [];
}

async function rawCount(query: ReturnType<typeof sql>): Promise<number> {
  const rows = await rawRows<{ c: number | string }>(query);
  const value = rows[0]?.c ?? 0;
  return typeof value === "string" ? Number.parseInt(value, 10) || 0 : value;
}

const NEEDLE = (q: unknown) => sql`plainto_tsquery('simple', normalize_search_text(${q}))`;

const DOC = {
  course: sql`to_tsvector('simple', normalize_search_text(courses.title || ' ' || courses.description))`,
  lesson: sql`to_tsvector('simple', normalize_search_text(lessons.title || ' ' || lessons.content))`,
  post: sql`to_tsvector('simple', normalize_search_text(blog_posts.title || ' ' || blog_posts.excerpt || ' ' || blog_posts.body_markdown))`,
  project: sql`to_tsvector('simple', normalize_search_text(courses.final_project))`,
  user: sql`to_tsvector('simple', normalize_search_text(blog_profiles.username || ' ' || blog_profiles.display_name || ' ' || blog_profiles.bio))`,
} as const;

function toHits(type: SearchResultType, rows: RawHit[]): SearchHit[] {
  return rows.map((row) => ({
    type,
    title: row.title,
    subtitle: row.subtitle ?? null,
    url: row.url,
    score: typeof row.score === "string" ? Number.parseFloat(row.score) || 0 : row.score,
  }));
}

export function createPgSearchRepository(): SearchRepository {
  return {
    async searchGroup({ query, type, limit }): Promise<SearchGroup> {
      const q = query.trim();
      if (q.length < 2) return { type, total: 0, hits: [] };
      const needle = NEEDLE(q);
      const cap = Math.min(Math.max(1, Math.floor(limit)), 50);

      switch (type) {
        case "exercise":
          // Exercises live in the typed content catalog (file projection with
          // DB publish state), not a searchable table — the search service
          // answers this group itself and never reaches the repository.
          return { type, total: 0, hits: [] };
        case "course": {
          const [hits, total] = await Promise.all([
            rawRows<RawHit>(sql`
              SELECT title, language || ' · سطح ' || level AS subtitle, '/courses/' || slug AS url,
                     ts_rank(${DOC.course}, ${needle}) AS score
              FROM courses
              WHERE published = true AND ${DOC.course} @@ ${needle}
              ORDER BY score DESC, order_index ASC
              LIMIT ${cap}`),
            rawCount(sql`SELECT count(*)::int AS c FROM courses WHERE published = true AND ${DOC.course} @@ ${needle}`),
          ]);
          return { type, total, hits: toHits("course", hits) };
        }
        case "lesson": {
          const [hits, total] = await Promise.all([
            rawRows<RawHit>(sql`
              SELECT lessons.title, 'درس در دوره ' || courses.title AS subtitle,
                     '/learn/' || courses.slug || '/' || lessons.slug AS url,
                     ts_rank(${DOC.lesson}, ${needle}) AS score
              FROM lessons
              INNER JOIN courses ON courses.id = lessons.course_id
              WHERE courses.published = true AND lessons.status = 'published' AND ${DOC.lesson} @@ ${needle}
              ORDER BY score DESC
              LIMIT ${cap}`),
            rawCount(sql`
              SELECT count(*)::int AS c
              FROM lessons INNER JOIN courses ON courses.id = lessons.course_id
              WHERE courses.published = true AND lessons.status = 'published' AND ${DOC.lesson} @@ ${needle}`),
          ]);
          return { type, total, hits: toHits("lesson", hits) };
        }
        case "post": {
          const [hits, total] = await Promise.all([
            rawRows<RawHit>(sql`
              SELECT title, 'مقاله · ' || coalesce((
                       SELECT blog_profiles.display_name FROM blog_profiles WHERE blog_profiles.user_id = blog_posts.author_id), '') AS subtitle,
                     '/blog/' || slug AS url,
                     ts_rank(${DOC.post}, ${needle}) AS score
              FROM blog_posts
              WHERE status = 'published' AND ${DOC.post} @@ ${needle}
              ORDER BY score DESC, published_at DESC NULLS LAST
              LIMIT ${cap}`),
            rawCount(sql`SELECT count(*)::int AS c FROM blog_posts WHERE status = 'published' AND ${DOC.post} @@ ${needle}`),
          ]);
          return { type, total, hits: toHits("post", hits) };
        }
        case "project": {
          const [hits, total] = await Promise.all([
            rawRows<RawHit>(sql`
              SELECT 'پروژه‌ی پایانی: ' || title AS title,
                     left(final_project, 160) AS subtitle,
                     '/courses/' || slug AS url,
                     ts_rank(${DOC.project}, ${needle}) AS score
              FROM courses
              WHERE published = true AND final_project <> '{}' AND ${DOC.project} @@ ${needle}
              ORDER BY score DESC
              LIMIT ${cap}`),
            rawCount(sql`SELECT count(*)::int AS c FROM courses WHERE published = true AND final_project <> '{}' AND ${DOC.project} @@ ${needle}`),
          ]);
          return { type, total, hits: toHits("project", hits) };
        }
        case "user": {
          const [hits, total] = await Promise.all([
            rawRows<RawHit>(sql`
              SELECT display_name AS title, '@' || username AS subtitle,
                     '/blog/author/' || username AS url,
                     ts_rank(${DOC.user}, ${needle}) AS score
              FROM blog_profiles
              WHERE ${DOC.user} @@ ${needle}
              ORDER BY score DESC
              LIMIT ${cap}`),
            rawCount(sql`SELECT count(*)::int AS c FROM blog_profiles WHERE ${DOC.user} @@ ${needle}`),
          ]);
          return { type, total, hits: toHits("user", hits) };
        }
      }
      // Exhaustiveness guard — every SearchResultType is handled above.
      throw new Error(`unsupported search type: ${type as string}`);
    },
  };
}
