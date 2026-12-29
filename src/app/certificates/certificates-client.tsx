"use client";

import { useState } from "react";
import { Award, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardTitle } from "@/components/ui/card";
import type { CertificateView, CompletedCourseInfo } from "@/server/services/projects";

interface CertificatesClientProps {
  initialCertificates: CertificateView[];
  completedCourses: CompletedCourseInfo[];
}

export function CertificatesClient({ initialCertificates, completedCourses }: CertificatesClientProps) {
  const [certificates, setCertificates] = useState<CertificateView[]>(initialCertificates);
  const [completed, setCompleted] = useState<CompletedCourseInfo[]>(completedCourses);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function issue(courseSlug: string) {
    setError(null);
    setBusySlug(courseSlug);
    try {
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseSlug }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok: boolean;
        error?: string;
        certificate?: { id: number; userId: number; courseSlug: string; code: string; revokedAt: string | null; issuedAt: string };
      };
      if (!res.ok || !data.ok || !data.certificate) {
        setError(
          data.error === "course_not_completed"
            ? "این دوره هنوز کامل نشده است؛ گواهی فقط پس از تکمیل همهٔ درس‌های دوره صادر می‌شود."
            : "صدور گواهی انجام نشد. دوباره تلاش کن.",
        );
        return;
      }
      const cert = data.certificate;
      const view: CertificateView = {
        id: cert.id,
        userId: cert.userId,
        courseSlug: cert.courseSlug,
        code: cert.code,
        revokedAt: cert.revokedAt ? new Date(cert.revokedAt) : null,
        issuedAt: new Date(cert.issuedAt),
        courseTitle: completed.find((c) => c.slug === courseSlug)?.title ?? courseSlug,
        valid: cert.revokedAt === null,
      };
      setCertificates((prev) => [view, ...prev.filter((c) => c.courseSlug !== courseSlug)]);
      setCompleted((prev) => prev.map((c) => (c.slug === courseSlug ? { ...c, hasCertificate: true } : c)));
    } catch {
      setError("اتصال برقرار نشد. دوباره تلاش کن.");
    } finally {
      setBusySlug(null);
    }
  }

  const issuable = completed.filter((c) => !c.hasCertificate);

  return (
    <div className="mt-6 space-y-6">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <Card>
        <CardTitle className="flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" aria-hidden />
          دوره‌های تکمیل‌شدهٔ من
        </CardTitle>
        {completed.length === 0 ? (
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            هنوز دوره‌ای را به‌طور کامل تمام نکرده‌ای. وقتی همهٔ درس‌های یک دوره کامل شد، گواهی همان
            دوره اینجا قابل صدور می‌شود.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {completed.map((course) => (
              <li key={course.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-[1.1rem] border border-border px-3 py-2">
                <span className="text-sm font-medium">
                  {course.title}
                  <span className="ms-2 text-xs text-muted-foreground">{course.lessonCount} درس</span>
                </span>
                {course.hasCertificate ? (
                  <Badge variant="success">گواهی صادر شده</Badge>
                ) : (
                  <Button type="button" size="sm" disabled={busySlug === course.slug} onClick={() => issue(course.slug)}>
                    {busySlug === course.slug ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                    صدور گواهی
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {issuable.length === 0 && completed.length > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">همهٔ دوره‌های تکمیل‌شده‌ات گواهی دارند.</p>
        ) : null}
      </Card>

      <section>
        <h2 className="text-lg font-bold">گواهی‌نامه‌های من</h2>
        {certificates.length === 0 ? (
          <Card className="mt-3">
            <p className="text-sm leading-7 text-muted-foreground">هنوز گواهی‌ای نداری.</p>
          </Card>
        ) : (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {certificates.map((cert) => (
              <Card key={cert.id}>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{cert.courseTitle}</CardTitle>
                  <Badge variant={cert.valid ? "success" : "error"}>{cert.valid ? "معتبر" : "باطل‌شده"}</Badge>
                </div>
                <dl className="mt-3 space-y-1 text-xs leading-6 text-muted-foreground">
                  <div>
                    کد تأیید:{" "}
                    <code dir="ltr" className="font-mono">
                      {cert.code}
                    </code>
                  </div>
                  <div>تاریخ صدور: {new Intl.DateTimeFormat("fa-IR").format(new Date(cert.issuedAt))}</div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ButtonLink href={`/certificates/verify/${cert.code}`} size="sm">
                    مشاهده و چاپ گواهی
                  </ButtonLink>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <p className="text-xs leading-6 text-muted-foreground">
        گواهی CodeNova گواهی داخلی همین پلتفرم است و به‌عنوان مدرک رسمی مورد تأیید هیچ نهاد بیرونی
        معرفی نمی‌شود. اصالت هر گواهی با کد تأیید و QR آن در صفحهٔ تأیید عمومی بررسی می‌شود.
      </p>
    </div>
  );
}
