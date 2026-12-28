import { HomePageContent } from "@/components/marketing/home-page-content";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { listPublicExercises, listPublicLessons } from "@/server/services/content-catalog";

// Featured courses, lesson/exercise totals all come from the DB projections
// (tag-revalidated on admin publish mutations); both projections fall back to
// the bundled content files when the database is unreadable.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const courses = await listCatalogCourses();
  const [exercises, lessonGroups] = await Promise.all([
    listPublicExercises(),
    Promise.all(courses.map((course) => listPublicLessons(course.slug))),
  ]);
  const totalLessons = lessonGroups.reduce((sum, lessons) => sum + lessons.length, 0);
  return <HomePageContent courses={courses} totalLessons={totalLessons} totalExercises={exercises.length} />;
}
