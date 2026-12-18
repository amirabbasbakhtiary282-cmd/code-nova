import { notFound } from "next/navigation";
import { CourseDetailClient } from "@/components/learning/course-detail-client";
import { courses } from "@/content/courses/courses";
import { getLessonsForCourse } from "@/content/courses";

export default async function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = courses.find((item) => item.slug === slug);

  if (!course) {
    notFound();
  }

  const lessons = getLessonsForCourse(slug) ?? [];
  const nextCourseTitle = course.nextCourseSlug
    ? courses.find((item) => item.slug === course.nextCourseSlug)?.title
    : undefined;

  return (
    <CourseDetailClient course={course} lessons={lessons} nextCourseTitle={nextCourseTitle} />
  );
}
