// Phase 4 — global search against PGlite: Persian-normalized FTS over the
// real normalize_search_text() installed by migration 0006_learning, with
// only published content visible.
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories, type AppRepositories } from "@/server/repositories";
import { searchGlobal, searchLearningPaths, searchCatalogExercises, normalizeSearchText } from "@/server/services/search";
import { lessonExercises } from "@/content/courses";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

let repos: AppRepositories;
let seq = 0;

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  const db = await getPgDb();
  await db.execute(
    sql`truncate table lesson_progress, notifications, blog_comments, blog_post_likes, blog_posts, blog_profiles, lessons, courses, audit_logs, user_roles, users restart identity cascade`,
  );
});

async function seedCourse(overrides: Partial<typeof schema.courses.$inferInsert> = {}) {
  const db = await getPgDb();
  const [row] = await db
    .insert(schema.courses)
    .values({
      slug: overrides.slug ?? "python-advanced",
      title: overrides.title ?? "آموزش پيشرفته پايتون", // stored with Arabic letter forms on purpose
      description: overrides.description ?? "از مقدمات تا پروژه‌های واقعی",
      language: overrides.language ?? "python",
      level: overrides.level ?? "advanced",
      published: overrides.published ?? true,
      orderIndex: overrides.orderIndex ?? 99,
      lessonCount: overrides.lessonCount ?? 10,
      durationMinutes: overrides.durationMinutes ?? 100,
      prerequisiteCourseSlugs: "[]",
      finalProject: overrides.finalProject ?? JSON.stringify({ title: "پروژه‌ی میانی", brief: "ساخت خط لوله داده خزانه", requirements: ["x"], deliverables: ["y"] }),
    })
    .returning();
  return row;
}

async function seedLesson(courseId: number, slug: string, title: string, content: string) {
  const db = await getPgDb();
  await db.insert(schema.lessons).values({
    courseId,
    slug,
    title,
    orderIndex: 1,
    durationMinutes: 10,
    content,
    codeExample: "{}",
    keyPoints: "[]",
    exercise: "[]",
    status: "published",
  });
}

async function makeUser(name: string) {
  seq += 1;
  return repos.users.createUser({
    name,
    email: `search-${seq}-${Date.now()}@example.test`,
    passwordHash: await hash("correct-horse-battery", 4),
  });
}

describe("normalize_search_text (SQL) parity with the TS mirror", () => {
  it("normalizes Arabic letter forms, digits and diacritics in the database", async () => {
    const db = await getPgDb();
    const rows = await db.execute(sql`SELECT normalize_search_text('پيشنهاد هایِ جستجویيِ ۱۲ کــتاب') AS n`);
    const value = (rows as unknown as { rows: Array<{ n: string }> }).rows[0]?.n;
    expect(value).toBe("پیشنهاد های جستجویی 12 کتاب");
  });
});

describe("searchGlobal", () => {
  it("finds courses with Persian-letter-form stored text using Persian-form queries", async () => {
    await seedCourse();
    const result = await searchGlobal("پایتون");
    const courses = result.groups.find((g) => g.type === "course");
    expect(courses?.total).toBe(1);
    expect(courses?.hits[0]?.url).toBe("/courses/python-advanced");
  });

  it("does not leak drafts of blog posts but finds published ones", async () => {
    const author = await makeUser("Writer");
    const db = await getPgDb();
    await db.insert(schema.blogProfiles).values({ userId: author.id, username: "searchwriter", displayName: "نویسنده جست‌وجوپذیر", bio: "" });
    const draft = await repos.blog.createDraft(author.id, { title: "مقاله پنهان پایتون", excerpt: "", bodyMarkdown: "متن مقاله پنهان که نباید در نتایج بیاید؛ حداقل بیست نویسه دارد." });
    expect(draft.status).toBe("draft");
    const published = await repos.blog.createDraft(author.id, { title: "پایتون در پروژه واقعی", excerpt: "خلاصه", bodyMarkdown: "متن مقاله منتشر شده درباره پایتون؛ حداقل بیست نویسه دارد." });
    await repos.blog.submitForReview({ authorId: author.id, postId: published.id });
    const transitioned = await repos.blog.staffTransition({ actorId: author.id, postId: published.id, to: "published" });
    expect(transitioned.ok).toBe(true);

    const result = await searchGlobal("پایتون", "post");
    expect(result.groups[0]?.total).toBe(1);
    expect(result.groups[0]?.hits[0]?.url).toBe(`/blog/${published.slug}`);
  });

  it("finds published lessons and never returns lessons of unpublished courses", async () => {
    const course = await seedCourse();
    await seedLesson(course.id, "lesson-one", " decorators در پایتون", "مفهوم decorator را با مثال‌های واقعی می‌بینیم");
    const hidden = await seedCourse({ slug: "hidden-course", published: false, title: "دوره پنهان decorators" });
    await seedLesson(hidden.id, "lesson-hidden", " decorators پنهان", "این درس نباید در نتایج بیاید");

    const result = await searchGlobal("decorators", "lesson");
    expect(result.groups[0]?.total).toBe(1);
    expect(result.groups[0]?.hits[0]?.url).toBe("/learn/python-advanced/lesson-one");
  });

  it("matches final projects and author profiles; path registry works offline", async () => {
    await seedCourse({ finalProject: JSON.stringify({ title: "پروژه‌ی خط لوله", brief: "ساخت pipeline داده خزانه", requirements: [], deliverables: [] }) });
    const projectHit = await searchGlobal("pipeline", "project");
    expect(projectHit.groups[0]?.total).toBe(1);

    const author = await makeUser("ProfileOwner");
    const db = await getPgDb();
    await db.insert(schema.blogProfiles).values({ userId: author.id, username: "pipeline_author", displayName: "نویسنده Pipeline", bio: "" });
    const userHit = await searchGlobal("pipeline", "user");
    expect(userHit.groups[0]?.total).toBe(1);
    expect(userHit.groups[0]?.hits[0]?.url).toBe("/blog/author/pipeline_author");

    const pathHit = searchLearningPaths("فرانت", 5);
    expect(pathHit.hits.some((h) => h.url.startsWith("/path#"))).toBe(true);
  });

  it("returns no groups for queries shorter than the minimum length", async () => {
    const result = await searchGlobal("ا");
    expect(result.groups).toEqual([]);
    expect(result.totalHits).toBe(0);
  });

  it("normalizes the query before submitting to FTS (ZWNJ & digit forms)", async () => {
    await seedCourse({ slug: "js-zwnj-course", title: "آموزش جاوااسکریپت عملی ۱۲", language: "javascript" });
    const result = await searchGlobal("جاوااسکریپت ۱۲", "course");
    expect(result.groups[0]?.total).toBeGreaterThanOrEqual(1);
    expect(normalizeSearchText("جاوااسکریپت ۱۲")).toBe("جاوااسکریپت 12");
  });
});
