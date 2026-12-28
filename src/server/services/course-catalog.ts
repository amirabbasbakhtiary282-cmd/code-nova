// Public course-catalog projection.
//
// One cached read path for every public discovery surface (catalog, course
// detail, home featured courses, lesson pages). The data comes from the DB
// projection of the content files (`courses` table, seeded idempotently),
// revalidated on admin publish/unpublish/reorder/create through
// `revalidateCatalog()`.
//
// Availability contract: if the database cannot be read (or the legacy
// sqlite driver — which has no projection), the site falls back to the
// content files with their file-level `published` flags — i.e. exactly the
// pre-admin behavior. The fallback is logged server-side and never fakes
// publication state; it just keeps the learning site up when the DB is down.
import { unstable_cache } from "next/cache";
import type { Course, CourseLevel, CourseLanguage, RunnerAvailability, FinalProject } from "@/types";
import { courses as fileCourses } from "@/content/courses/courses";
import { getRepositories } from "@/server/repositories";
import type { AdminCourseRow } from "@/server/repositories";

export const CATALOG_TAG = "course-catalog";
const CATALOG_REVALIDATE_SECONDS = 300;

function toCourse(row: AdminCourseRow): Course {
  const finalProject =
    row.finalProject && typeof row.finalProject === "object"
      ? (row.finalProject as FinalProject)
      : { title: "", brief: "", requirements: [], deliverables: [] };
  return {
    // Stable synthetic id: catalog items are keyed by slug anyway, and the
    // DB id is not meaningful to the client bundle.
    id: `course-${row.slug}`,
    slug: row.slug,
    title: row.title,
    description: row.description,
    language: row.language as CourseLanguage,
    level: row.level as CourseLevel,
    lessonCount: row.lessonCount,
    durationMinutes: row.durationMinutes,
    published: row.published,
    order: row.order,
    runnerAvailability: row.runnerAvailability as RunnerAvailability,
    prerequisiteCourseSlugs: row.prerequisiteCourseSlugs,
    nextCourseSlug: row.nextCourseSlug ?? undefined,
    finalProject,
  };
}

function fallbackCatalog(): Course[] {
  return [...fileCourses].sort((a, b) => a.order - b.order);
}

/**
 * Published courses in display order. Cached; call `revalidateCatalog()` from
 * admin mutations to make publication/ordering changes visible immediately.
 */
export const listCatalogCourses = unstable_cache(
  async (): Promise<Course[]> => {
    try {
      const rows = await getRepositories().adminCourses.listPublishedCatalog();
      return rows.map(toCourse);
    } catch (error) {
      console.error(
        "[course-catalog] DB unavailable — serving bundled catalog (publication state from content files)",
        error instanceof Error ? error.name : "unknown",
      );
      return fallbackCatalog().filter((course) => course.published);
    }
  },
  ["course-catalog-v1"],
  { tags: [CATALOG_TAG], revalidate: CATALOG_REVALIDATE_SECONDS },
);

/** A published course by slug, or null (unpublished / unknown / DB down-and-file-hidden). */
export const getCatalogCourse = unstable_cache(
  async (slug: string): Promise<Course | null> => {
    const courses = await listCatalogCourses();
    return courses.find((course) => course.slug === slug) ?? null;
  },
  ["course-catalog-by-slug-v1"],
  { tags: [CATALOG_TAG], revalidate: CATALOG_REVALIDATE_SECONDS },
);

/** Admin mutations call `updateTag(CATALOG_TAG)` (Server Actions) from `next/cache`. */
export const CATALOG_REVALIDATE = CATALOG_REVALIDATE_SECONDS;
