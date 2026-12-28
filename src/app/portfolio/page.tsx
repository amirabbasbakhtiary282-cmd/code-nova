import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { getRepositories } from "@/server/repositories";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Portfolio پروژه‌ها | کدنوا",
  description: "پروژه‌های عمومی یادگیرندگان کدنوا که خودشان انتشار داده‌اند.",
};

export default async function PortfolioPage() {
  const projects = await getRepositories().projects.listPublicProjects(60).catch(() => []);

  return (
    <main className="page-container">
      <h1 className="page-title">Portfolio پروژه‌ها</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
        فقط پروژه‌هایی اینجا هستند که سازنده‌شان خودش «عمومی» کرده است. پروژهٔ خصوصی هیچ‌وقت اینجا
        نمایش داده نمی‌شود.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.length === 0 ? (
          <Card className="sm:col-span-2 lg:col-span-3">
            <p className="text-sm leading-7 text-muted-foreground">
              هنوز پروژهٔ عمومی‌ای منتشر نشده است. اگر پروژه‌ای ساخته‌ای، از صفحهٔ «پروژه‌های من»
              نمایشش را عمومی کن تا اینجا دیده شود.
            </p>
          </Card>
        ) : (
          projects.map((project) => (
            <Card key={project.id}>
              <CardTitle>
                <Link href={`/projects/${project.id}`} className="hover:text-primary">
                  {project.title}
                </Link>
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">ساختهٔ {project.ownerName}</p>
              {project.description ? (
                <p className="mt-2 line-clamp-3 text-sm leading-7 text-muted-foreground">{project.description}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {project.technologies.slice(0, 5).map((t) => (
                  <Badge key={t} variant="neutral">
                    {t}
                  </Badge>
                ))}
                <Badge variant="primary">
                  {project.milestones.filter((m) => m.done).length}/{project.milestones.length} مرحله
                </Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </main>
  );
}
