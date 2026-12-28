import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { activeAccountId } from "@/server/authz/account";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { getProjectForViewer } from "@/server/services/projects";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  draft: "پیش‌نویس",
  in_progress: "در حال انجام",
  completed: "تکمیل‌شده",
};

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isInteger(projectId) || projectId <= 0) notFound();

  const viewerId = await activeAccountId();
  const project = await getProjectForViewer(viewerId, projectId);
  if (!project) notFound();

  const doneCount = project.milestones.filter((m) => m.done).length;

  return (
    <main className="page-container page-container--narrow">
      <p className="text-xs text-muted-foreground">
        <Link href="/projects" className="text-primary hover:underline">
          پروژه‌های من
        </Link>
        {" ← "}
        {project.title}
      </p>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <h1 className="page-title">{project.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Badge variant="primary">{STATUS_LABEL[project.status] ?? project.status}</Badge>
          <Badge variant={project.visibility === "public" ? "success" : "neutral"}>
            {project.visibility === "public" ? "عمومی در Portfolio" : "خصوصی"}
          </Badge>
          {project.isOwner ? <Badge variant="info">پروژهٔ تو</Badge> : null}
        </div>
      </div>

      {!project.isOwner && project.ownerName ? (
        <p className="mt-2 text-sm text-muted-foreground">ساختهٔ {project.ownerName}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {project.technologies.map((t) => (
          <Badge key={t} variant="neutral">
            {t}
          </Badge>
        ))}
        {project.courseSlug ? (
          <Link href={`/courses/${project.courseSlug}`} className="chip">
            دورهٔ مرتبط: {project.courseSlug}
          </Link>
        ) : null}
      </div>

      {project.description ? (
        <Card className="mt-6">
          <p className="whitespace-pre-wrap text-sm leading-8">{project.description}</p>
        </Card>
      ) : null}

      {project.repoUrl ? (
        <Card className="mt-4">
          <CardTitle>لینک پروژه</CardTitle>
          <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-primary hover:underline" dir="ltr">
            {project.repoUrl}
          </a>
        </Card>
      ) : null}

      <Card className="mt-4">
        <CardTitle>
          مرحله‌های پروژه ({doneCount}/{project.milestones.length} انجام شده)
        </CardTitle>
        {project.milestones.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">هنوز مرحله‌ای ثبت نشده است.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {project.milestones.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-sm">
                {m.done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className={m.done ? "text-muted-foreground line-through" : ""}>{m.title}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-6 text-xs leading-6 text-muted-foreground">
        ارزیابی کیفیت بر اساس مرحله‌های انجام‌شده و کامل‌بودن پروژه انجام می‌شود؛ کد را با Nova Code
        در صفحهٔ درس‌ها بررسی کن.
      </p>
    </main>
  );
}
