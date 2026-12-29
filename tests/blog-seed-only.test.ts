// Blog-only editorial seed (seedBlogEditorialPosts / db:seed:blog): the
// narrow production path that publishes Nova Blog articles without touching
// courses, lessons, exercises, progress or accounts.
//
// Proves, against a fully seeded baseline:
//   - all 61 editorial articles exist and the 36 newest are `published`;
//   - re-running the blog seed never duplicates articles;
//   - moderation-owned fields (status, like/comment counters) of existing
//     articles survive a re-seed — a hidden article stays hidden;
//   - course catalog, a normal user's progress rows and account data are
//     byte-identical before and after the blog-only seed;
//   - the dedicated workflow stays manual-only, main-only and blog-only.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import {
  countPublishedEditorialPosts,
  seedBlogEditorialPosts,
  seedPostgresContent,
} from "@/db/seed.pg";
import * as schema from "@/db/schema.pg";
import type { AppPgDatabase } from "@/db/pg-types";
import { BLOG_ARTICLES, EDITORIAL_AUTHOR } from "@/content/blog-articles";
import { ARTICLES_PART_4 } from "@/content/blog-articles/articles-part-4";
import { ARTICLES_PART_5 } from "@/content/blog-articles/articles-part-5";
import { ARTICLES_PART_6 } from "@/content/blog-articles/articles-part-6";
import { ARTICLES_PART_7 } from "@/content/blog-articles/articles-part-7";
import { ARTICLES_PART_8 } from "@/content/blog-articles/articles-part-8";
import { ARTICLES_PART_9 } from "@/content/blog-articles/articles-part-9";

const NEW_ARTICLES = [
  ...ARTICLES_PART_4,
  ...ARTICLES_PART_5,
  ...ARTICLES_PART_6,
  ...ARTICLES_PART_7,
  ...ARTICLES_PART_8,
  ...ARTICLES_PART_9,
];

let db: AppPgDatabase;
const DUMMY_EMAIL = "blog-seed-isolation@example.test";
let dummyUserId: number | null = null;

async function tableCount(table: typeof schema.courses | typeof schema.lessons | typeof schema.exercises | typeof schema.users | typeof schema.enrollments | typeof schema.lessonProgress | typeof schema.blogPosts): Promise<number> {
  const [row] = await db.select({ value: count() }).from(table);
  return row?.value ?? 0;
}

async function editorialRows() {
  return db.select().from(schema.blogPosts).where(eq(schema.blogPosts.kind, "editorial"));
}

beforeAll(async () => {
  db = await getPgDb();
  // Full baseline seed (same as production content), then exercise only the
  // blog-only path below.
  await seedPostgresContent(db);
});

afterAll(async () => {
  // Leave the shared test database exactly as the baseline seed left it.
  await db
    .update(schema.blogPosts)
    .set({ status: "published", likeCount: 0, commentCount: 0 })
    .where(eq(schema.blogPosts.kind, "editorial"));
});

describe("blog-only editorial seed: published set", () => {
  it("seeds all 61 editorial articles, and all 36 new ones are published", async () => {
    const rows = await editorialRows();
    expect(rows).toHaveLength(61);
    expect(new Set(rows.map((r) => r.slug))).toEqual(new Set(BLOG_ARTICLES.map((a) => a.slug)));
    expect(rows.every((r) => r.status === "published")).toBe(true);

    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    expect(NEW_ARTICLES).toHaveLength(36);
    for (const article of NEW_ARTICLES) {
      const row = bySlug.get(article.slug);
      expect(row, article.slug).toBeDefined();
      expect(row!.status, article.slug).toBe("published");
      expect(row!.kind, article.slug).toBe("editorial");
      expect(row!.category, article.slug).toBe(article.category);
    }
    expect(await countPublishedEditorialPosts(db)).toBe(61);
  });

  it("editorial author is the seeded newsroom identity under every article", async () => {
    const [author] = await db.select().from(schema.users).where(eq(schema.users.email, EDITORIAL_AUTHOR.email));
    expect(author).toBeDefined();
    const rows = await editorialRows();
    expect(rows.every((r) => r.authorId === author.id)).toBe(true);
    const [profile] = await db
      .select()
      .from(schema.blogProfiles)
      .where(eq(schema.blogProfiles.userId, author.id));
    expect(profile?.username).toBe(EDITORIAL_AUTHOR.username);
  });
});

describe("blog-only editorial seed: isolation from the rest of the database", () => {
  it("leaves courses, lessons, exercises, progress and accounts untouched", async () => {
    // A normal user with real progress rows, created before the blog seed.
    const [course] = await db.select().from(schema.courses).limit(1);
    expect(course).toBeDefined();
    const [lesson] = await db
      .select()
      .from(schema.lessons)
      .where(eq(schema.lessons.courseId, course.id))
      .limit(1);
    expect(lesson).toBeDefined();

    const [dummy] = await db
      .insert(schema.users)
      .values({ name: "Blog Seed Probe", email: DUMMY_EMAIL, passwordHash: "not-a-real-hash-for-tests" })
      .returning({ id: schema.users.id });
    dummyUserId = dummy.id;
    await db.insert(schema.enrollments).values({ userId: dummy.id, courseId: course.id });
    const [progress] = await db
      .insert(schema.lessonProgress)
      .values({
        userId: dummy.id,
        lessonId: lesson.id,
        courseSlug: course.slug,
        lessonSlug: lesson.slug,
        status: "completed",
        completedAt: new Date(),
      })
      .returning();

    try {
      const before = {
        courses: await tableCount(schema.courses),
        lessons: await tableCount(schema.lessons),
        exercises: await tableCount(schema.exercises),
        users: await tableCount(schema.users),
        enrollments: await tableCount(schema.enrollments),
        progress: await tableCount(schema.lessonProgress),
      };
      const [userBefore] = await db.select().from(schema.users).where(eq(schema.users.id, dummy.id));
      const [progressBefore] = await db
        .select()
        .from(schema.lessonProgress)
        .where(eq(schema.lessonProgress.id, progress.id));

      const upserted = await seedBlogEditorialPosts(db);
      expect(upserted).toBe(61);

      expect(await tableCount(schema.courses)).toBe(before.courses);
      expect(await tableCount(schema.lessons)).toBe(before.lessons);
      expect(await tableCount(schema.exercises)).toBe(before.exercises);
      expect(await tableCount(schema.users)).toBe(before.users);
      expect(await tableCount(schema.enrollments)).toBe(before.enrollments);
      expect(await tableCount(schema.lessonProgress)).toBe(before.progress);

      const [userAfter] = await db.select().from(schema.users).where(eq(schema.users.id, dummy.id));
      expect(userAfter).toEqual(userBefore);
      const [progressAfter] = await db
        .select()
        .from(schema.lessonProgress)
        .where(eq(schema.lessonProgress.id, progress.id));
      expect(progressAfter).toEqual(progressBefore);
    } finally {
      await db.delete(schema.lessonProgress).where(eq(schema.lessonProgress.userId, dummy.id));
      await db.delete(schema.enrollments).where(eq(schema.enrollments.userId, dummy.id));
      await db.delete(schema.users).where(eq(schema.users.id, dummy.id));
      dummyUserId = null;
    }
  });
});

describe("blog-only editorial seed: idempotency and moderation ownership", () => {
  it("re-running twice neither duplicates nor resurrects/hides articles nor resets counters", async () => {
    // Simulate real moderation + engagement on one old and one new article.
    const [oldRow] = await db
      .select()
      .from(schema.blogPosts)
      .where(eq(schema.blogPosts.slug, "digital-security-basics"));
    const [newRow] = await db
      .select()
      .from(schema.blogPosts)
      .where(eq(schema.blogPosts.slug, "what-is-docker"));
    expect(oldRow).toBeDefined();
    expect(newRow).toBeDefined();

    await db
      .update(schema.blogPosts)
      .set({ status: "hidden", likeCount: 7, commentCount: 3 })
      .where(eq(schema.blogPosts.id, oldRow.id));
    await db
      .update(schema.blogPosts)
      .set({ likeCount: 11, commentCount: 5 })
      .where(eq(schema.blogPosts.id, newRow.id));

    expect(await seedBlogEditorialPosts(db)).toBe(61);
    expect(await seedBlogEditorialPosts(db)).toBe(61);

    const rows = await editorialRows();
    expect(rows).toHaveLength(61);
    expect(new Set(rows.map((r) => r.slug)).size).toBe(61);

    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    const oldAfter = bySlug.get("digital-security-basics")!;
    expect(oldAfter.id).toBe(oldRow.id);
    expect(oldAfter.status).toBe("hidden");
    expect(oldAfter.likeCount).toBe(7);
    expect(oldAfter.commentCount).toBe(3);

    const newAfter = bySlug.get("what-is-docker")!;
    expect(newAfter.id).toBe(newRow.id);
    expect(newAfter.status).toBe("published");
    expect(newAfter.likeCount).toBe(11);
    expect(newAfter.commentCount).toBe(5);

    // Restore moderation state so other suites see the pristine baseline.
    await db
      .update(schema.blogPosts)
      .set({ status: "published", likeCount: 0, commentCount: 0 })
      .where(eq(schema.blogPosts.id, oldRow.id));
    await db
      .update(schema.blogPosts)
      .set({ likeCount: 0, commentCount: 0 })
      .where(eq(schema.blogPosts.id, newRow.id));
    expect(await countPublishedEditorialPosts(db)).toBe(61);
  });
});

describe("blog-only seed: script and workflow contract", () => {
  const workflow = readFileSync(
    path.resolve(process.cwd(), ".github/workflows/blog-editorial-seed.yml"),
    "utf8",
  );

  it("exposes an npm script that runs the dedicated blog seed script", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts["db:seed:blog"]).toContain("scripts/db-seed-blog.ts");
    expect(existsSync(path.resolve(process.cwd(), "scripts/db-seed-blog.ts"))).toBe(true);
  });

  it("workflow is manual-only and main-only", () => {
    expect(workflow).toMatch(/^on:\s*\n\s+workflow_dispatch:\s*$/m);
    expect(workflow).not.toMatch(/^\s{2}push:/m);
    expect(workflow).not.toMatch(/^\s{2}pull_request(_target)?:/m);
    expect(workflow).not.toMatch(/^\s{2}schedule:/m);
    expect(workflow).toContain("github.event_name == 'workflow_dispatch'");
    expect(workflow).toContain("github.ref == 'refs/heads/main'");
    expect(workflow).toMatch(/concurrency:\s*\n\s+group:\s*blog-editorial-seed\s*\n\s+cancel-in-progress:\s*false/);
    expect(workflow).toMatch(/permissions:\s*\n\s+contents:\s*read/);
  });

  it("workflow writes only via db:seed:blog against PRODUCTION_DATABASE_URL", () => {
    expect(workflow).toContain("secrets.PRODUCTION_DATABASE_URL");
    expect(workflow).toContain("DATABASE_URL: ${{ secrets.PRODUCTION_DATABASE_URL }}");
    expect(workflow).toContain('DB_DRIVER: postgres');
    expect(workflow).toContain('DB_SSL_REJECT_UNAUTHORIZED: "true"');
    expect(workflow).toContain('DB_AUTO_MIGRATE: "false"');
    expect(workflow).toContain('DB_AUTO_SEED: "false"');
    expect(workflow).toContain("npm run db:seed:blog");
    // No full seed, no migrations, no provisioning, no error swallowing.
    expect(workflow).not.toMatch(/npm run db:seed(?!:blog)/);
    expect(workflow).not.toContain("db:migrate");
    expect(workflow).not.toContain("admin:provision");
    expect(workflow).not.toContain("continue-on-error");
    expect(workflow.toUpperCase()).not.toContain("DROP TABLE");
    expect(workflow.toUpperCase()).not.toContain("TRUNCATE");
    expect(workflow.toUpperCase()).not.toContain("DELETE FROM");
  });

  it("workflow pre-checks connection/schema before writing and reports counts after", () => {
    const preCheckIdx = workflow.indexOf("Pre-check database connection and schema (read-only)");
    const seedStepIdx = workflow.indexOf("Seed Nova Blog editorial posts (idempotent upsert)");
    expect(preCheckIdx).toBeGreaterThan(-1);
    expect(seedStepIdx).toBeGreaterThan(preCheckIdx);
    expect(workflow).toContain("npm run db:status");
    expect(workflow).toContain("seed-output.txt");
    expect(workflow).toContain("GITHUB_STEP_SUMMARY");
  });
});
