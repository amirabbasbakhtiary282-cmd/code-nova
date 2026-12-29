// Idempotent content seed for PostgreSQL — courses, lessons and exercises come
// from the typed content files (single source of truth for the frontend) and
// are upserted by slug, so re-running never duplicates rows and never breaks
// slug-referenced progress rows.
//
// Port of ./seed.ts (SQLite): identical values and identical conflict targets,
// with the synchronous better-sqlite3 calls replaced by awaited Postgres calls.
import { and, count, eq } from "drizzle-orm";
import { courses as contentCourses } from "@/content/courses/courses";
import { exercisesOf, lessonExercises, lessonsByCourse } from "@/content/courses";
import { BLOG_ARTICLES, EDITORIAL_AUTHOR } from "@/content/blog-articles";
import type { AppPgDatabase } from "./pg-types";
import * as schema from "./schema.pg";

export type SeedCounts = { courses: number; lessons: number; exercises: number; blogArticles: number };

/**
 * Password hash for the seeded newsroom account. The plaintext was a random
 * 256-bit token generated once and discarded, so this account can never be
 * logged into — it exists only as the editorial author identity. Editorial
 * posts are published content, not a credential.
 */
const EDITORIAL_PASSWORD_HASH = "$2b$10$Pl20/oum0AlzWQ6lc4K91eOKUnFhWpLviLEfQ8Owm8RQZmsbSRnnW";

/**
 * Upserts all content. Safe to call on every boot: rows are matched by their
 * stable slugs, so IDs (and therefore user progress) never change.
 */
export async function seedPostgresContent(db: AppPgDatabase): Promise<SeedCounts> {
  const counts: SeedCounts = { courses: 0, lessons: 0, exercises: 0, blogArticles: 0 };

  for (const course of contentCourses) {
    await db
      .insert(schema.courses)
      .values({
        slug: course.slug,
        title: course.title,
        description: course.description,
        language: course.language,
        level: course.level,
        published: course.published,
        orderIndex: course.order,
        lessonCount: course.lessonCount,
        durationMinutes: course.durationMinutes,
        runnerAvailability: course.runnerAvailability,
        prerequisiteCourseSlugs: JSON.stringify(course.prerequisiteCourseSlugs),
        nextCourseSlug: course.nextCourseSlug ?? null,
        finalProject: JSON.stringify(course.finalProject),
      })
      .onConflictDoUpdate({
        target: schema.courses.slug,
        // Operational ownership split: `published` and `orderIndex` are owned
        // by the admin panel once the row exists; re-seeding refreshes other
        // fields only. New rows still take the file values on INSERT.
        set: {
          title: course.title,
          description: course.description,
          language: course.language,
          level: course.level,
          lessonCount: course.lessonCount,
          durationMinutes: course.durationMinutes,
          runnerAvailability: course.runnerAvailability,
          prerequisiteCourseSlugs: JSON.stringify(course.prerequisiteCourseSlugs),
          nextCourseSlug: course.nextCourseSlug ?? null,
          finalProject: JSON.stringify(course.finalProject),
        },
      });
    counts.courses += 1;
  }

  for (const [courseSlug, lessons] of Object.entries(lessonsByCourse)) {
    const [courseRow] = await db.select().from(schema.courses).where(eq(schema.courses.slug, courseSlug));
    if (!courseRow) continue;

    for (const lesson of lessons) {
      await db
        .insert(schema.lessons)
        .values({
          courseId: courseRow.id,
          slug: lesson.slug,
          title: lesson.title,
          orderIndex: lesson.order,
          durationMinutes: lesson.durationMinutes,
          content: lesson.content,
          codeExample: JSON.stringify(lesson.codeExample),
          keyPoints: JSON.stringify(lesson.keyPoints),
          exercise: JSON.stringify(exercisesOf(lesson)),
          whyItMatters: lesson.whyItMatters,
          prerequisites: lesson.prerequisites,
          secondCodeExample: JSON.stringify(lesson.secondCodeExample),
          mistakes: JSON.stringify(lesson.mistakes),
          nextLessonHint: lesson.nextLessonHint,
          stuckHints: JSON.stringify(lesson.stuckHints),
          relatedLessonSlug: lesson.relatedLessonSlug,
          relatedCourseSlug: lesson.relatedCourseSlug ?? null,
        })
        .onConflictDoUpdate({
          target: [schema.lessons.courseId, schema.lessons.slug],
          set: {
            title: lesson.title,
            orderIndex: lesson.order,
            durationMinutes: lesson.durationMinutes,
            content: lesson.content,
            codeExample: JSON.stringify(lesson.codeExample),
            keyPoints: JSON.stringify(lesson.keyPoints),
            exercise: JSON.stringify(exercisesOf(lesson)),
            whyItMatters: lesson.whyItMatters,
            prerequisites: lesson.prerequisites,
            secondCodeExample: JSON.stringify(lesson.secondCodeExample),
            mistakes: JSON.stringify(lesson.mistakes),
            nextLessonHint: lesson.nextLessonHint,
            stuckHints: JSON.stringify(lesson.stuckHints),
            relatedLessonSlug: lesson.relatedLessonSlug,
            relatedCourseSlug: lesson.relatedCourseSlug ?? null,
          },
        });
      counts.lessons += 1;
    }
  }

  for (const exercise of lessonExercises) {
    const [courseRow] = await db.select().from(schema.courses).where(eq(schema.courses.slug, exercise.courseSlug));
    if (!courseRow) continue;
    const courseLessons = await db.select().from(schema.lessons).where(eq(schema.lessons.courseId, courseRow.id));
    const lessonRow = courseLessons.find((l) => l.slug === exercise.lessonSlug);

    await db
      .insert(schema.exercises)
      .values({
        courseId: courseRow.id,
        lessonId: lessonRow?.id ?? null,
        slug: exercise.slug,
        title: exercise.title,
        description: exercise.description,
        language: exercise.language,
        level: exercise.level,
        starterCode: exercise.starterCode,
        expectedHint: exercise.expectedHint,
        steps: JSON.stringify(exercise.steps),
        hint: exercise.hint ?? null,
        difficulty: exercise.difficulty,
        runnerAvailable: exercise.runnerAvailable,
      })
      .onConflictDoUpdate({
        target: schema.exercises.slug,
        set: {
          courseId: courseRow.id,
          lessonId: lessonRow?.id ?? null,
          title: exercise.title,
          description: exercise.description,
          language: exercise.language,
          level: exercise.level,
          starterCode: exercise.starterCode,
          expectedHint: exercise.expectedHint,
          steps: JSON.stringify(exercise.steps),
          hint: exercise.hint ?? null,
          difficulty: exercise.difficulty,
          runnerAvailable: exercise.runnerAvailable,
        },
      });
    counts.exercises += 1;
  }

  counts.blogArticles = await seedBlogEditorialPosts(db);

  return counts;
}

/**
 * Upserts ONLY the Nova Blog editorial content: the seeded newsroom author
 * identity, its blog profile, and every article in BLOG_ARTICLES.
 *
 * Idempotent by stable slug. On conflict it refreshes content fields only —
 * never `status`, like/comment counters or any moderation-owned data — so an
 * article a moderator hid stays hidden and engagement counts survive a
 * re-seed. New articles are inserted as `status: "published"`,
 * `kind: "editorial"`. Touches no course/lesson/exercise/progress/user data
 * beyond ensuring the editorial author row itself.
 *
 * Returns the number of editorial articles upserted.
 */
export async function seedBlogEditorialPosts(db: AppPgDatabase): Promise<number> {
  let blogArticles = 0;

  // --- Nova Blog editorial (media) articles -----------------------------------
  // Seeded newsroom content, upserted by slug like the course catalog. The
  // seeded author is a system identity (non-loginable, see hash above).
  // Moderation ownership: on re-seed we refresh content fields only — never
  // status/like/comment counters — so an article a moderator hid stays hidden.
  const [editorialUser] = await db
    .insert(schema.users)
    .values({
      name: EDITORIAL_AUTHOR.displayName,
      email: EDITORIAL_AUTHOR.email,
      passwordHash: EDITORIAL_PASSWORD_HASH,
    })
    .onConflictDoUpdate({
      target: schema.users.email,
      set: { name: EDITORIAL_AUTHOR.displayName },
    })
    .returning({ id: schema.users.id });
  if (editorialUser) {
    await db
      .insert(schema.blogProfiles)
      .values({
        userId: editorialUser.id,
        username: EDITORIAL_AUTHOR.username,
        displayName: EDITORIAL_AUTHOR.displayName,
        bio: EDITORIAL_AUTHOR.bio,
      })
      .onConflictDoUpdate({
        target: schema.blogProfiles.userId,
        set: { displayName: EDITORIAL_AUTHOR.displayName, bio: EDITORIAL_AUTHOR.bio },
      });

    for (const article of BLOG_ARTICLES) {
      await db
        .insert(schema.blogPosts)
        .values({
          authorId: editorialUser.id,
          slug: article.slug,
          title: article.title,
          excerpt: article.excerpt,
          bodyMarkdown: article.bodyMarkdown,
          status: "published",
          kind: "editorial",
          category: article.category,
          tags: JSON.stringify(article.tags),
          coverImage: article.coverImage,
          sources: JSON.stringify(article.sources),
          videoUrl: article.videoUrl ?? "",
          publishedAt: new Date(`${article.publishedAt}T09:00:00Z`),
        })
        .onConflictDoUpdate({
          target: schema.blogPosts.slug,
          set: {
            title: article.title,
            excerpt: article.excerpt,
            bodyMarkdown: article.bodyMarkdown,
            kind: "editorial",
            category: article.category,
            tags: JSON.stringify(article.tags),
            coverImage: article.coverImage,
            sources: JSON.stringify(article.sources),
            videoUrl: article.videoUrl ?? "",
            publishedAt: new Date(`${article.publishedAt}T09:00:00Z`),
          },
        });
      blogArticles += 1;
    }
  }

  return blogArticles;
}

/** Number of editorial posts currently published (read-only count). */
export async function countPublishedEditorialPosts(db: AppPgDatabase): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(schema.blogPosts)
    .where(and(eq(schema.blogPosts.kind, "editorial"), eq(schema.blogPosts.status, "published")));
  return row?.value ?? 0;
}
