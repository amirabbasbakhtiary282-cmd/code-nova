import type { Metadata } from "next";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { CoursesCatalogClient } from "./courses-catalog-client";

export const metadata: Metadata = {
  title: "دوره‌ها — کدنوا",
  description: "کاتالوگ دوره‌های برنامه‌نویسی فارسی کدنوا؛ مسیرهای مرحله‌ای از پایه‌های وب تا الگوریتم و پایگاه داده.",
};

// Rendered at request time so publication/ordering changes from the admin
// panel take effect immediately (the catalog projection itself is cached and
// revalidated by tag on every admin mutation).
export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const courses = await listCatalogCourses();
  return <CoursesCatalogClient courses={courses} />;
}
