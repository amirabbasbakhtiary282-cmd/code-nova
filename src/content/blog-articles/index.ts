import { ARTICLES_PART_1 } from "./articles-part-1";
import { ARTICLES_PART_2 } from "./articles-part-2";
import { ARTICLES_PART_3 } from "./articles-part-3";
import { BLOG_CATEGORY_SLUGS, type BlogArticle } from "./types";

export * from "./types";

/** All editorial articles, newest first. The seed upserts exactly this set. */
export const BLOG_ARTICLES: readonly BlogArticle[] = [
  ...ARTICLES_PART_1,
  ...ARTICLES_PART_2,
  ...ARTICLES_PART_3,
].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

export function getBlogArticleBySlug(slug: string): BlogArticle | undefined {
  return BLOG_ARTICLES.find((a) => a.slug === slug);
}

export function isValidBlogCategory(slug: string): boolean {
  return BLOG_CATEGORY_SLUGS.includes(slug);
}

/** Articles sharing category (first) or tags with the given one, excluding itself. */
export function relatedBlogArticles(article: BlogArticle, limit = 3): BlogArticle[] {
  const scored = BLOG_ARTICLES.filter((a) => a.slug !== article.slug).map((a) => {
    const sharedTags = a.tags.filter((t) => article.tags.includes(t)).length;
    const score = (a.category === article.category ? 2 : 0) + sharedTags;
    return { article: a, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score || y.article.publishedAt.localeCompare(x.article.publishedAt))
    .slice(0, limit)
    .map((s) => s.article);
}
