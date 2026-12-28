import { lessonExercises } from "@/content/courses";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { LabClient } from "./lab-client";

// Exercise visibility follows the published catalog (DB projection).
export const dynamic = "force-dynamic";

export default async function LabPage() {
  const courses = await listCatalogCourses();
  const published = new Set(courses.map((course) => course.slug));
  const exercises = lessonExercises.filter((exercise) => published.has(exercise.courseSlug));
  return <LabClient exercises={exercises} />;
}
