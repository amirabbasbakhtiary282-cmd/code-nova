import { HomePageContent } from "@/components/marketing/home-page-content";
import { listCatalogCourses } from "@/server/services/course-catalog";

// Featured courses and stats come from the DB projection (tag-revalidated on
// admin publish/reorder/create); lesson totals stay file-derived.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const courses = await listCatalogCourses();
  return <HomePageContent courses={courses} />;
}
