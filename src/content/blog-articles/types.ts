// Nova Blog — editorial (media) article model.
//
// Editorial articles are versioned, typed content in the repository — the
// same single-source-of-truth pattern as courses (`src/content/courses`).
// They are seeded into `blog_posts` with `kind = 'editorial'` by
// `src/db/seed.pg.ts` (idempotent by slug; never on production via request
// path — seeding is an explicit deploy step). Community posts keep
// `kind = 'community'` and go through the user authoring/review flow.
// The two kinds are always labeled distinctly in the UI.

export interface BlogArticleSource {
  label: string;
  url: string;
}

export interface BlogArticle {
  /** Stable, human-readable slug; also the seeded blog_posts slug. */
  slug: string;
  title: string;
  /** <= 280 chars, rendered as the card/feed excerpt. */
  excerpt: string;
  /** Markdown body. Headings (##/###) drive the sticky table of contents. */
  bodyMarkdown: string;
  /** One of BLOG_CATEGORIES slugs. */
  category: string;
  tags: string[];
  /** Project-owned cover asset (generated SVG under /public/images/blog). */
  coverImage: string;
  /** ISO date (YYYY-MM-DD) of first publication. */
  publishedAt: string;
  /** Verified sources for factual claims. Empty video links are never invented. */
  sources: BlogArticleSource[];
  /** Optional related YouTube video — only when verified relevant. */
  videoUrl?: string;
}

export interface BlogCategory {
  slug: string;
  label: string;
  description: string;
}

export const BLOG_CATEGORIES: readonly BlogCategory[] = [
  { slug: "ai", label: "هوش مصنوعی", description: "ابزارها، کاربردها و محدودیت‌های هوش مصنوعی برای برنامه‌نویسان" },
  { slug: "programming", label: "برنامه‌نویسی", description: "زبان‌ها، مفاهیم و مهارت‌های فنی برنامه‌نویسی" },
  { slug: "career", label: "بازار کار", description: "مسیر شغلی، رزومه، استخدام و رشد حرفه‌ای" },
  { slug: "security", label: "امنیت و حریم خصوصی", description: "امنیت دیجیتال برای همه، نه فقط متخصص‌ها" },
  { slug: "tools", label: "ابزارهای توسعه", description: "ابزارهایی که هر برنامه‌نویسی باید بشناسد" },
  { slug: "hardware", label: "سخت‌افزار", description: "انتخاب تجهیزات و راه‌اندازی میز کار" },
  { slug: "future", label: "آیندهٔ فناوری", description: "روندها و مهارت‌های فردا" },
  { slug: "learning", label: "راهنمای یادگیری", description: "برای دانش‌آموزان و تازه‌واردهای دنیای فناوری" },
] as const;

export const BLOG_CATEGORY_SLUGS: readonly string[] = BLOG_CATEGORIES.map((c) => c.slug);

export function blogCategoryLabel(slug: string): string {
  return BLOG_CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}

/** The seeded editorial author identity (a blog profile, not a login account to share). */
export const EDITORIAL_AUTHOR = {
  username: "codenova-media",
  displayName: "تحریریهٔ کدنوا",
  bio: "مقالات تحریریه و راهنمای کاربردی تیم کدنوا؛ جدا از نوشته‌های جامعهٔ کاربران.",
  email: "newsroom@codenova.local",
} as const;

/** Reading-time estimate: ~180 Persian words per minute, minimum 1 minute. */
export function estimateReadingMinutes(markdown: string): number {
  const words = markdown.replace(/[#>*`\-[\]()|]/g, " ").split(/\s+/).filter((w) => w.trim().length > 0).length;
  return Math.max(1, Math.round(words / 180));
}

export interface TocEntry {
  level: 2 | 3;
  text: string;
  /** Deterministic anchor id shared by the TOC and the markdown renderer. */
  id: string;
}

/**
 * Extract ##/### headings (outside fenced code) in document order.
 * Ids are positional (`ch-1`, `ch-2`, …) so the client renderer can assign
 * the exact same ids without depending on Persian slug rules.
 */
export function extractToc(markdown: string): TocEntry[] {
  const entries: TocEntry[] = [];
  let inFence = false;
  let counter = 0;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    counter += 1;
    entries.push({
      level: match[1].length === 2 ? 2 : 3,
      text: match[2].replace(/[*_`]/g, "").trim(),
      id: `ch-${counter}`,
    });
  }
  return entries;
}
