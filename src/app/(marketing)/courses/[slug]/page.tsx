import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/learning/course-detail-client";
import { listPublicLessons } from "@/server/services/content-catalog";
import { getCatalogCourse, listCatalogCourses } from "@/server/services/course-catalog";
import { getPublicQuiz } from "@/server/services/quiz-service";

// Publication state and catalog metadata come from the DB projection (cached,
// tag-revalidated by admin mutations); lessons are DB-backed too, with a
// file fallback when the database is unavailable.
export const dynamic = "force-dynamic";

export default async function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = await getCatalogCourse(slug);

  // Unknown or unpublished courses do not exist for the public.
  if (!course) {
    notFound();
  }

  const lessons = await listPublicLessons(slug);
  const catalog = await listCatalogCourses();
  // An unpublished "next" course must not leak from this page either.
  const nextCourseTitle = course.nextCourseSlug
    ? catalog.find((item) => item.slug === course.nextCourseSlug)?.title
    : undefined;
  const finalExamQuestions = getPublicQuiz("course", slug);

  return (
    <CourseDetailClient course={course} lessons={lessons} nextCourseTitle={nextCourseTitle} finalExamQuestions={finalExamQuestions ?? []} />
  );
}
