// Public content-studio projection: published lessons and exercises.
//
// Mirrors course-catalog.ts. Admin mutations to lessons/exercises (publish,
// unpublish, edit, rollback) invalidate the CONTENT_TAG cache, so the public
// site only ever serves rows whose `status = 'published'` (and whose parent
// course is published).
//
// Availability contract: when the database cannot be read (or the legacy
// sqlite driver — which has no projection), the site falls back to the
// content files, exactly the pre-admin behavior: file courses marked
// published expose their file lessons/exercises. The fallback is logged
// server-side and never fabricates publication state.
import { unstable_cache } from "next/cache";
import type { Lesson } from "@/types";
import { courses as fileCourses } from "@/content/courses/courses";
import {
  getLessonsForCourse,
  lessonExercises,
  type LessonExerciseItem,
} from "@/content/courses";
import { getRepositories } from "@/server/repositories";

export const CONTENT_TAG = "content-studio";
const CONTENT_REVALIDATE_SECONDS = 300;

const filePublishedCourses = new Set(
  fileCourses.filter((course) => course.published).map((course) => course.slug),
);

function fileFallbackLessons(courseSlug: string): Lesson[] {
  if (!filePublishedCourses.has(courseSlug)) return [];
  return getLessonsForCourse(courseSlug) ?? [];
}

function fileFallbackExercises(): LessonExerciseItem[] {
  return lessonExercises.filter((exercise) => filePublishedCourses.has(exercise.courseSlug));
}

/** Published lessons for a course, in display order (DB-backed; file fallback). */
export const listPublicLessons = unstable_cache(
  async (courseSlug: string): Promise<Lesson[]> => {
    try {
      return await getRepositories().adminContent.listPublicLessons(courseSlug);
    } catch (error) {
      console.error(
        "[content-studio] DB unavailable — serving bundled lessons (file publication state)",
        error instanceof Error ? error.name : "unknown",
      );
      return fileFallbackLessons(courseSlug);
    }
  },
  ["content-studio-lessons-v1"],
  { tags: [CONTENT_TAG], revalidate: CONTENT_REVALIDATE_SECONDS },
);

/** One published lesson by slug, or null (draft / unknown / DB down-and-file-hidden). */
export const getPublicLesson = unstable_cache(
  async (courseSlug: string, lessonSlug: string): Promise<Lesson | null> => {
    try {
      return await getRepositories().adminContent.getPublicLesson(courseSlug, lessonSlug);
    } catch (error) {
      console.error(
        "[content-studio] DB unavailable — serving bundled lesson (file publication state)",
        error instanceof Error ? error.name : "unknown",
      );
      return fileFallbackLessons(courseSlug).find((lesson) => lesson.slug === lessonSlug) ?? null;
    }
  },
  ["content-studio-lesson-v1"],
  { tags: [CONTENT_TAG], revalidate: CONTENT_REVALIDATE_SECONDS },
);

/** Published exercise items across the catalog (DB-backed; file fallback). */
export const listPublicExercises = unstable_cache(
  async (): Promise<LessonExerciseItem[]> => {
    try {
      const items = await getRepositories().adminContent.listPublicExerciseItems();
      return items as unknown as LessonExerciseItem[];
    } catch (error) {
      console.error(
        "[content-studio] DB unavailable — serving bundled exercises (file publication state)",
        error instanceof Error ? error.name : "unknown",
      );
      return fileFallbackExercises();
    }
  },
  ["content-studio-exercises-v1"],
  { tags: [CONTENT_TAG], revalidate: CONTENT_REVALIDATE_SECONDS },
);

/** Admin mutations call `updateTag(CONTENT_TAG)` (Server Actions) from `next/cache`. */
export const CONTENT_REVALIDATE = CONTENT_REVALIDATE_SECONDS;
