// Nova Blog editorial (media) seed: 61 sourced Persian articles, seeded as
// published `kind='editorial'` posts distinct from community writing.
import { existsSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { getPgDb } from "@/db/pg";
import { seedPostgresContent } from "@/db/seed.pg";
import {
  BLOG_ARTICLES,
  BLOG_CATEGORY_SLUGS,
  EDITORIAL_AUTHOR,
  estimateReadingMinutes,
  extractToc,
} from "@/content/blog-articles";
import { getRepositories, type AppRepositories } from "@/server/repositories";

let repos: AppRepositories;

beforeAll(async () => {
  repos = getRepositories();
  // Idempotent seed (also restores editorial rows if another suite truncated
  // blog tables in the shared-database mode).
  await seedPostgresContent(await getPgDb());
});

describe("editorial content invariants", () => {
  it("has exactly 61 articles with unique slugs", () => {
    expect(BLOG_ARTICLES).toHaveLength(61);
    expect(new Set(BLOG_ARTICLES.map((a) => a.slug)).size).toBe(61);
  });

  it("every article is complete: excerpt, structured body, tags, sources, cover", () => {
    for (const article of BLOG_ARTICLES) {
      expect(article.excerpt.length, article.slug).toBeLessThanOrEqual(280);
      expect(article.excerpt.length, article.slug).toBeGreaterThan(40);
      expect(article.bodyMarkdown.length, article.slug).toBeGreaterThan(800);
      expect(extractToc(article.bodyMarkdown).length, article.slug).toBeGreaterThanOrEqual(3);
      expect(article.tags.length, article.slug).toBeGreaterThanOrEqual(2);
      expect(BLOG_CATEGORY_SLUGS, article.slug).toContain(article.category);
      expect(article.sources.length, article.slug).toBeGreaterThanOrEqual(1);
      for (const source of article.sources) {
        expect(() => new URL(source.url), article.slug).not.toThrow();
      }
      // No fabricated video links: absent, or a real YouTube URL.
      if (article.videoUrl) {
        expect(article.videoUrl, article.slug).toMatch(/^https:\/\/(www\.)?youtube\.com\//);
      }
      // Cover asset is a project-owned file that exists.
      expect(existsSync(path.join(process.cwd(), "public", article.coverImage)), article.slug).toBe(true);
      // Publication dates are sane (not in the future relative to the seed era).
      const published = new Date(article.publishedAt);
      expect(Number.isNaN(published.getTime()), article.slug).toBe(false);
      expect(published.getUTCFullYear(), article.slug).toBe(2026);
    }
  });

  it("no duplicate titles or near-duplicate bodies", () => {
    const titles = BLOG_ARTICLES.map((a) => a.title);
    expect(new Set(titles).size).toBe(titles.length);
    const bodies = BLOG_ARTICLES.map((a) => a.bodyMarkdown.slice(0, 200));
    expect(new Set(bodies).size).toBe(bodies.length);
  });

  it("extractToc assigns positional ids matching the markdown renderer scheme", () => {
    const toc = extractToc("## یک\nمتن\n### دو\n```\n## نادیده\n```\n## سه");
    expect(toc.map((t) => t.id)).toEqual(["ch-1", "ch-2", "ch-3"]);
    expect(toc.map((t) => t.level)).toEqual([2, 3, 2]);
  });

  it("reading-time estimate is at least one minute and grows with length", () => {
    expect(estimateReadingMinutes("کوتاه")).toBe(1);
    expect(estimateReadingMinutes("واژه ".repeat(720))).toBeGreaterThanOrEqual(4);
  });
});

describe("seeded editorial posts in the database", () => {
  it("seeds 61 published editorial posts under the newsroom author", async () => {
    const editorial = await repos.blog.listFeed({ feed: "latest", viewerId: null, page: 1, pageSize: 100, kind: "editorial" });
    expect(editorial.total).toBe(61);
    expect(editorial.items).toHaveLength(61);
    expect(new Set(editorial.items.map((p) => p.author.username))).toEqual(new Set([EDITORIAL_AUTHOR.username]));
    for (const item of editorial.items) {
      expect(item.kind).toBe("editorial");
      expect(item.status).toBe("published");
      expect(item.coverImage).toMatch(/^\/images\/blog\/.+\.svg$/);
      expect(item.readingMinutes ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it("category filter returns exactly that category's articles", async () => {
    const expected = BLOG_ARTICLES.filter((a) => a.category === "ai").length;
    const filtered = await repos.blog.listFeed({ feed: "latest", viewerId: null, page: 1, pageSize: 50, kind: "editorial", category: "ai" });
    expect(filtered.total).toBe(expected);
    expect(filtered.items.every((p) => p.category === "ai")).toBe(true);
  });

  it("article detail carries parsed sources and metadata", async () => {
    const post = await repos.blog.getPostBySlug("digital-security-basics", null, false);
    expect(post).not.toBeNull();
    expect(post!.kind).toBe("editorial");
    expect(post!.category).toBe("security");
    expect(post!.sources!.length).toBeGreaterThanOrEqual(1);
    expect(post!.sources![0].url).toMatch(/^https:\/\//);
    expect(post!.bodyMarkdown).toContain("##");
  });

  it("search finds editorial articles without counting community posts", async () => {
    const found = await repos.blog.listFeed({ feed: "latest", viewerId: null, page: 1, pageSize: 50, kind: "editorial", search: "PostgreSQL" });
    expect(found.items.some((p) => p.slug === "postgresql-vs-mysql-sqlite")).toBe(true);
    expect(found.items.every((p) => p.kind === "editorial")).toBe(true);
  });
});
