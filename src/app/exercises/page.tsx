import type { Metadata } from "next";
import { listPublicExercises } from "@/server/services/content-catalog";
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
  // DB-backed published exercises (file fallback inside the projection).
  const exercises = await listPublicExercises();
  return <ExercisesClient courses={courses} exercises={exercises} />;
}
