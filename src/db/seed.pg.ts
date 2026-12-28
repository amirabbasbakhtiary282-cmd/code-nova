// Idempotent content seed for PostgreSQL — courses, lessons and exercises come
// from the typed content files (single source of truth for the frontend) and
// are upserted by slug, so re-running never duplicates rows and never breaks
// slug-referenced progress rows.
//
// Port of ./seed.ts (SQLite): identical values and identical conflict targets,
// with the synchronous better-sqlite3 calls replaced by awaited Postgres calls.
import { eq } from "drizzle-orm";
import { courses as contentCourses } from "@/content/courses/courses";
import { exercisesOf, lessonExercises, lessonsByCourse } from "@/content/courses";
import type { AppPgDatabase } from "./pg-types";
import * as schema from "./schema.pg";

export type SeedCounts = { courses: number; lessons: number; exercises: number };

/**
 * Upserts all content. Safe to call on every boot: rows are matched by their
 * stable slugs, so IDs (and therefore user progress) never change.
 */
export async function seedPostgresContent(db: AppPgDatabase): Promise<SeedCounts> {
  const counts: SeedCounts = { courses: 0, lessons: 0, exercises: 0 };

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

  return counts;
}
