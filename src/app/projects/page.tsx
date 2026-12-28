import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import { getRepositories } from "@/server/repositories";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { ProjectsClient } from "./projects-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "پروژه‌های من | کدنوا",
  description: "پروژه‌های یادگیری‌ات را بساز، مرحله‌بندی کن و در Portfolio منتشر کن.",
};

export default async function ProjectsPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/projects");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }

  const [projects, courses] = await Promise.all([
    getRepositories().projects.listOwnProjects(access.account.id).catch(() => []),
    listCatalogCourses().catch(() => []),
  ]);

  return (
    <main className="page-container">
      <h1 className="page-title">پروژه‌های من</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
        یادگیری را به ساختن تبدیل کن: هر پروژه را با فناوری‌ها و مرحله‌هایش (Milestone) ثبت کن،
        پیشرفت را علامت بزن و وقتی آماده شدی در Portfolio عمومی نمایش بده.
      </p>
      <ProjectsClient
        initialProjects={projects}
        courses={courses.map((c) => ({ slug: c.slug, title: c.title }))}
      />
    </main>
  );
}
