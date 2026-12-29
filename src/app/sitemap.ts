import type { MetadataRoute } from "next";
import { courses } from "@/content/courses/courses";
import { lessonsByCourse } from "@/content/courses";
import { getRepositories } from "@/server/repositories";

// Generated at request time, never at build time: the production build must
// not require a database. Blog posts are read through the repository layer in
// a try/catch — if the DB is unreachable the sitemap still serves the static
// public pages plus the content-file course/lesson tree (the source of truth).
export const dynamic = "force-dynamic";

function baseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.AUTH_URL ?? "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

const STATIC_PATHS: Array<{ path: string; priority: number }> = [
  { path: "/", priority: 1 },
  { path: "/courses", priority: 0.9 },
  { path: "/exercises", priority: 0.7 },
  { path: "/lab", priority: 0.7 },
  { path: "/blog", priority: 0.8 },
  { path: "/search", priority: 0.4 },
];

/** Published blog posts only, newest first, capped so the sitemap stays bounded. */
async function blogPostEntries(base: string): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  try {
    const repos = getRepositories();
    const pageSize = 100;
    for (let page = 1; page <= 5; page++) {
      const { items } = await repos.blog.listFeed({
        feed: "latest",
        viewerId: null,
        page,
        pageSize,
      });
      if (items.length === 0) break;
      for (const post of items) {
        entries.push({
          url: `${base}/blog/${post.slug}`,
          lastModified: post.publishedAt ?? post.createdAt,
          changeFrequency: "weekly",
          priority: 0.6,
        });
      }
      if (items.length < pageSize) break;
    }
  } catch {
    // DB unreachable — content-file entries below are still served.
  }
  return entries;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();

  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map(({ path, priority }) => ({
    url: `${base}${path}`,
    changeFrequency: "weekly",
    priority,
  }));

  const courseEntries: MetadataRoute.Sitemap = [];
  for (const course of courses) {
    if (!course.published) continue;
    courseEntries.push({
      url: `${base}/courses/${course.slug}`,
      changeFrequency: "weekly",
      priority: 0.9,
    });
    for (const lesson of lessonsByCourse[course.slug as keyof typeof lessonsByCourse] ?? []) {
      courseEntries.push({
        url: `${base}/learn/${course.slug}/${lesson.slug}`,
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  }

  return [...staticEntries, ...courseEntries, ...(await blogPostEntries(base))];
}
