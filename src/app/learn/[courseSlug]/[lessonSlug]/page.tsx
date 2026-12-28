import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonViewClient } from "@/components/learning/lesson-view-client";
import { getPublicLesson, listPublicLessons } from "@/server/services/content-catalog";
import { getCatalogCourse, listCatalogCourses } from "@/server/services/course-catalog";
import { getPublicQuiz } from "@/server/services/quiz-service";

interface LessonPageProps {
  params: Promise<{ courseSlug: string; lessonSlug: string }>
}

// Each lesson gets its own unique title/description — the site practices the
// SEO rules it teaches in the meta-tags lesson (unique title, «topic | site»).
export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { courseSlug, lessonSlug } = await params;
  const course = await getCatalogCourse(courseSlug);
  if (!course) return {};
  const lesson = await getPublicLesson(courseSlug, lessonSlug);
  if (!lesson) return {};
  const summary = lesson.summary ?? lesson.whyItMatters ?? course?.description ?? "";
  return {
    // The root layout's title template appends «| کدنوا» — pass the bare title.
    title: lesson.title,
    description: summary.slice(0, 155),
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { courseSlug, lessonSlug } = await params;
  // Publication is enforced server-side from the DB projection: unknown or
  // unpublished courses do not exist for the public.
  const course = await getCatalogCourse(courseSlug);
  if (!course) {
    notFound();
  }
  const lessons = await listPublicLessons(courseSlug);
  const lesson = lessons.find((item) => item.slug === lessonSlug) ?? (await getPublicLesson(courseSlug, lessonSlug));

  if (!lesson) {
    notFound();
  }

  const currentIndex = lessons.findIndex((item) => item.slug === lessonSlug);
  const nextLesson = lessons[currentIndex + 1];
  const catalog = await listCatalogCourses();
  const nextCourse = course.nextCourseSlug
    ? catalog.find((item) => item.slug === course.nextCourseSlug)
    : undefined;
  const relatedCourseSlug = lesson.relatedCourseSlug ?? courseSlug;
  const relatedLesson = relatedCourseSlug === courseSlug
    ? lessons.find((item) => item.slug === lesson.relatedLessonSlug)
    : (await listPublicLessons(relatedCourseSlug)).find((item) => item.slug === lesson.relatedLessonSlug);
  const quizQuestions = getPublicQuiz("lesson", courseSlug, lessonSlug);

  return (
    <LessonViewClient
        courseSlug={courseSlug}
        courseTitle={course?.title ?? courseSlug}
        lesson={lesson}
        allLessons={lessons}
        nextLessonSlug={nextLesson?.slug}
        runnerAvailable={course?.runnerAvailability === "browser"}
        nextCourseSlug={nextCourse?.slug}
        nextCourseTitle={nextCourse?.title}
        relatedLesson={relatedLesson}
        relatedCourseSlug={relatedCourseSlug}
        quizQuestions={quizQuestions ?? []}
    />
  );
}
