"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Circle, FolderPlus, Loader2, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { ProjectRecord, ProjectStatus, ProjectVisibility } from "@/server/repositories/types";

const STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: "پیش‌نویس",
  in_progress: "در حال انجام",
  completed: "تکمیل‌شده",
};

interface ProjectsClientProps {
  initialProjects: ProjectRecord[];
  courses: Array<{ slug: string; title: string }>;
}

export function ProjectsClient({ initialProjects, courses }: ProjectsClientProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>(initialProjects);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [technologies, setTechnologies] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("in_progress");
  const [courseSlug, setCourseSlug] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [visibility, setVisibility] = useState<ProjectVisibility>("private");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<number, string>>({});

  async function api(path: string, init?: RequestInit): Promise<{ ok: boolean; [k: string]: unknown }> {
    const res = await fetch(path, {
      headers: { "content-type": "application/json" },
      ...init,
    });
    const data = (await res.json().catch(() => ({}))) as { ok: boolean; [k: string]: unknown };
    if (!res.ok || !data.ok) {
      const message = typeof data.message === "string" ? data.message : "درخواستی انجام نشد. دوباره تلاش کن.";
      throw new Error(message);
    }
    return data;
  }

  function replaceProject(updated: ProjectRecord) {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await api("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          technologies: technologies ? technologies.split(/[,،]/).map((t) => t.trim()).filter(Boolean) : [],
          status,
          courseSlug: courseSlug || null,
          repoUrl: repoUrl || null,
          visibility,
        }),
      });
      const project = data.project as ProjectRecord;
      setProjects((prev) => [project, ...prev]);
      setTitle("");
      setDescription("");
      setTechnologies("");
      setRepoUrl("");
      setCourseSlug("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ساخت پروژه ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  async function patchProject(id: number, body: Record<string, unknown>) {
    setError(null);
    try {
      const data = await api(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      replaceProject(data.project as ProjectRecord);
    } catch (err) {
      setError(err instanceof Error ? err.message : "به‌روزرسانی ناموفق بود.");
    }
  }

  async function deleteProject(id: number) {
    if (!window.confirm("این پروژه و مرحله‌هایش حذف شود؟ این کار برگشت‌پذیر نیست.")) return;
    setError(null);
    try {
      await api(`/api/projects/${id}`, { method: "DELETE" });
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "حذف ناموفق بود.");
    }
  }

  async function addMilestone(projectId: number) {
    const draft = (milestoneDrafts[projectId] ?? "").trim();
    if (!draft) return;
    setError(null);
    try {
      const data = await api(`/api/projects/${projectId}/milestones`, {
        method: "POST",
        body: JSON.stringify({ title: draft }),
      });
      const milestone = data.milestone as ProjectRecord["milestones"][number];
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, milestones: [...p.milestones, milestone] } : p)),
      );
      setMilestoneDrafts((prev) => ({ ...prev, [projectId]: "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "افزودن مرحله ناموفق بود.");
    }
  }

  async function toggleMilestone(projectId: number, milestoneId: number, done: boolean) {
    setError(null);
    try {
      const data = await api(`/api/projects/${projectId}/milestones/${milestoneId}`, {
        method: "PATCH",
        body: JSON.stringify({ done }),
      });
      const milestone = data.milestone as ProjectRecord["milestones"][number];
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, milestones: p.milestones.map((m) => (m.id === milestoneId ? milestone : m)) }
            : p,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "به‌روزرسانی مرحله ناموفق بود.");
    }
  }

  async function deleteMilestone(projectId: number, milestoneId: number) {
    setError(null);
    try {
      await api(`/api/projects/${projectId}/milestones/${milestoneId}`, { method: "DELETE" });
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, milestones: p.milestones.filter((m) => m.id !== milestoneId) } : p,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "حذف مرحله ناموفق بود.");
    }
  }

  return (
    <div className="mt-6">
      {error ? (
        <Alert variant="error" className="mb-4">
          {error}
        </Alert>
      ) : null}

      <Card>
        <CardTitle className="flex items-center gap-2">
          <FolderPlus className="h-5 w-5 text-primary" aria-hidden />
          پروژهٔ جدید
        </CardTitle>
        <form onSubmit={createProject} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">عنوان پروژه *</span>
            <input className="field w-full" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="مثلاً: وب‌اپ یادداشت روزانه" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">فناوری‌ها (با ویرگول جدا کن)</span>
            <input className="field w-full" value={technologies} onChange={(e) => setTechnologies(e.target.value)} placeholder="React, PostgreSQL" dir="ltr" style={{ textAlign: "left" }} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">توضیحات</span>
            <textarea className="field w-full" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="این پروژه چه مسئله‌ای را حل می‌کند؟" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">وضعیت</span>
            <select className="field w-full" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
              <option value="draft">پیش‌نویس</option>
              <option value="in_progress">در حال انجام</option>
              <option value="completed">تکمیل‌شده</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">مرتبط با دوره</span>
            <select className="field w-full" value={courseSlug} onChange={(e) => setCourseSlug(e.target.value)}>
              <option value="">بدون دوره</option>
              {courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">آدرس مخزن/نمایش (https)</span>
            <input className="field w-full" dir="ltr" style={{ textAlign: "left" }} value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/you/project" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">نمایش در Portfolio</span>
            <select className="field w-full" value={visibility} onChange={(e) => setVisibility(e.target.value as ProjectVisibility)}>
              <option value="private">خصوصی (فقط من)</option>
              <option value="public">عمومی در Portfolio</option>
            </select>
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
              ساخت پروژه
            </Button>
          </div>
        </form>
      </Card>

      <div className="mt-6 space-y-4">
        {projects.length === 0 ? (
          <Card>
            <p className="text-sm leading-7 text-muted-foreground">
              هنوز پروژه‌ای نساخته‌ای. اولین پروژه‌ات را بساز و مرحله‌هایش را یکی‌یکی کامل کن —
              یا از یک دوره، پروژهٔ نهایی‌اش را بردار و اینجا ثبت کن.
            </p>
          </Card>
        ) : (
          projects.map((project) => {
            const doneCount = project.milestones.filter((m) => m.done).length;
            return (
              <Card key={project.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>{project.title}</CardTitle>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="primary">{STATUS_LABEL[project.status]}</Badge>
                      <Badge variant={project.visibility === "public" ? "success" : "neutral"}>
                        {project.visibility === "public" ? "عمومی در Portfolio" : "خصوصی"}
                      </Badge>
                      {project.courseSlug ? <Badge variant="neutral">دوره: {project.courseSlug}</Badge> : null}
                      {project.technologies.map((t) => (
                        <Badge key={t} variant="neutral">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => patchProject(project.id, { visibility: project.visibility === "public" ? "private" : "public" })}>
                      {project.visibility === "public" ? "خصوصی کن" : "عمومی کن"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => patchProject(project.id, { status: project.status === "completed" ? "in_progress" : "completed" })}>
                      {project.status === "completed" ? "بازگشت به انجام" : "تکمیل‌شده علامت بزن"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => deleteProject(project.id)} aria-label={`حذف ${project.title}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                {project.description ? <p className="mt-3 text-sm leading-7 text-muted-foreground">{project.description}</p> : null}
                {project.repoUrl ? (
                  <p className="mt-2 text-sm">
                    <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" dir="ltr">
                      {project.repoUrl}
                    </a>
                  </p>
                ) : null}

                <div className="mt-4 border-t border-border pt-3">
                  <p className="text-sm font-medium">
                    مرحله‌ها ({doneCount}/{project.milestones.length} انجام شده)
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {project.milestones.map((m) => (
                      <li key={m.id} className="flex items-center gap-2 text-sm">
                        <button
                          type="button"
                          onClick={() => toggleMilestone(project.id, m.id, !m.done)}
                          aria-pressed={m.done}
                          aria-label={m.done ? "انجام‌نشده کن" : "انجام‌شده علامت بزن"}
                          className="shrink-0"
                        >
                          {m.done ? <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> : <Circle className="h-5 w-5 text-muted-foreground" aria-hidden />}
                        </button>
                        <span className={m.done ? "text-muted-foreground line-through" : ""}>{m.title}</span>
                        <button type="button" onClick={() => deleteMilestone(project.id, m.id)} className="text-muted-foreground hover:text-error" aria-label={`حذف مرحله ${m.title}`}>
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex gap-2">
                    <input
                      className="field flex-1"
                      value={milestoneDrafts[project.id] ?? ""}
                      onChange={(e) => setMilestoneDrafts((prev) => ({ ...prev, [project.id]: e.target.value }))}
                      placeholder="مرحلهٔ بعدی… (مثلاً: راه‌اندازی پایگاه داده)"
                      aria-label={`مرحلهٔ جدید برای ${project.title}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void addMilestone(project.id);
                        }
                      }}
                    />
                    <Button type="button" size="sm" onClick={() => addMilestone(project.id)} disabled={!(milestoneDrafts[project.id] ?? "").trim()}>
                      افزودن
                    </Button>
                  </div>
                  <p className="mt-3 text-xs">
                    <Link href={`/projects/${project.id}`} className="text-primary hover:underline">
                      صفحهٔ این پروژه ←
                    </Link>
                  </p>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
