import type { Metadata } from "next";
import { lessonExercises } from "@/content/courses";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { ExercisesClient } from "./exercises-client";

export const metadata: Metadata = {
  title: "تمرین‌ها — کدنوا",
  description: "تمرین‌های عملی و چالش‌های ترکیبی فارسی برای تثبیت مهارت برنامه‌نویسی.",
};

// Exercise visibility follows the published catalog (DB projection), so
// unpublished courses never leak through this listing.
export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const courses = await listCatalogCourses();
  const published = new Set(courses.map((course) => course.slug));
  const exercises = lessonExercises.filter((exercise) => published.has(exercise.courseSlug));
  return <ExercisesClient courses={courses} exercises={exercises} />;
}
