import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronLeft, Clock3, GraduationCap, Lock } from "lucide-react";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import { buildLearningPathView } from "@/server/services/learning-paths";
import { ActivePathSelect, SkipCourseButton } from "./path-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "مسیر یادگیری",
  description: "مسیرهای گلچین‌شده برای یادگیری از صفر تا ساخت پروژه‌ی واقعی، با پیش‌نیازهای شفاف و امکان رد کردن محتوای بلدشده.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function LearningPathPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/path");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }

  const view = await buildLearningPathView(access.account.id);
  const next = view.primaryPath?.nextNode ?? null;
  const anyProgress = view.paths.some((path) => path.percent > 0 || path.completedCount > 0);

  return (
    <main className="page-container">
      <PageIntro
        eyebrow="یادگیری هدایت‌شده"
        title="مسیر یادگیری تو"
        description="ترتیب دوره‌ها بر اساس پیش‌نیازها محاسبه می‌شود؛ «این را بلدم» محتوای بلدشده را از مسیرت خارج می‌کند (بدون امتیاز). همه چیز شفاف است — علت هر قفل و پیشنهاد را می‌بینی."
        actions={<ButtonLink href="/onboarding" variant="outline" size="sm">ویرایش پروفایل یادگیری</ButtonLink>}
      />

      {view.onboardingState === "pending" ? (
        <Alert variant="info" className="mb-4">
          هنوز پروفایل یادگیری‌ات را نساخته‌ای. <Link href="/onboarding" className="font-semibold text-primary hover:underline">چند دقیقه‌ای آزمایشش کن</Link> تا پیشنهادها دقیق‌تر شوند — اختیاری است.
        </Alert>
      ) : null}

      {next ? (
        <Card className="mb-6 border-primary/25 bg-primary/5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-start gap-4">
              <span className="rounded-[1.75rem] border border-primary/25 bg-primary/10 p-3"><GraduationCap className="h-6 w-6 text-primary" aria-hidden /></span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">گام بعدی پیشنهادی — مسیر «{view.primaryPath?.definition.title}»</p>
                <p className="mt-1 text-lg font-extrabold text-foreground">{next.title}</p>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">{next.reason}</p>
              </div>
            </div>
            <ButtonLink href={`/courses/${next.slug}`} size="md">شروع / ادامه <ChevronLeft className="h-4 w-4" aria-hidden /></ButtonLink>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>پیشرفت این دوره</span>
              <span dir="ltr">{next.completedLessons}/{next.totalLessons} درس</span>
            </div>
            <Progress value={next.percent} label={`پیشرفت ${next.title}`} />
          </div>
        </Card>
      ) : anyProgress ? (
        <Alert variant="success" className="mb-6"><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4" aria-hidden /> همه‌ی دوره‌های مسیر اصلی‌ات را تمام یا رد کرده‌ای — آفرین! مسیر دیگری انتخاب کن یا سراغ مقاله‌ها برو.</span></Alert>
      ) : null}

      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <Tabs defaultValue={view.primaryPath?.definition.slug ?? view.paths[0]?.definition.slug ?? "frontend"}>
          <TabsList className="flex-wrap">
            {view.paths.map((path) => (
              <TabsTrigger key={path.definition.slug} value={path.definition.slug}>{path.definition.title.replace("مسیر ", "")}</TabsTrigger>
            ))}
          </TabsList>
          {view.paths.map((path) => (
            <TabsContent key={path.definition.slug} value={path.definition.slug}>
              <Card id={path.definition.slug} className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-foreground">{path.definition.title}</h2>
                    <p className="mt-1 text-xs leading-6 text-muted-foreground">{path.definition.summary}</p>
                    <p className="mt-1 text-[11px] leading-6 text-muted-foreground"><span className="font-semibold text-foreground">خروجی: </span>{path.definition.outcome}</p>
                  </div>
                  <div className="shrink-0 text-left">
                    <p className="text-2xl font-extrabold tabular-nums text-primary" dir="ltr">{path.percent}٪</p>
                    <p className="text-[10px] text-muted-foreground">{path.completedCount} از {path.totalCount} دوره تکمیل/رد</p>
                  </div>
                </div>
                <div className="mt-3"><Progress value={path.percent} label={`پیشرفت ${path.definition.title}`} /></div>

                <ol className="mt-5 space-y-3">
                  {path.nodes.map((node, index) => {
                    const chip = {
                      completed: { label: "تکمیل‌شده", className: "border-success/40 bg-success/10 text-success" },
                      skipped: { label: "رد شده توسط تو", className: "border-primary/40 bg-primary/10 text-primary" },
                      in_progress: { label: "در حال یادگیری", className: "border-warning/40 bg-warning/10 text-warning" },
                      available: { label: "آماده‌ی شروع", className: "border-border bg-surface-elevated text-muted-foreground" },
                      locked: { label: "قفل", className: "border-border bg-surface-elevated text-muted-foreground" },
                    }[node.state];
                    const locked = node.state === "locked";
                    return (
                      <li key={node.slug} className={cn("flex items-start gap-3 rounded-[1.75rem] border p-4", locked ? "border-border/60 opacity-75" : "border-border")}>
                        <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold tabular-nums text-muted-foreground">
                          {node.state === "completed" ? "✓" : index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {locked ? (
                              <span className="text-sm font-bold text-muted-foreground">{node.title}</span>
                            ) : (
                              <Link href={`/courses/${node.slug}`} className="text-sm font-bold text-foreground hover:text-primary">{node.title}</Link>
                            )}
                            <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold", chip.className)}>
                              {locked ? <Lock className="h-3 w-3" aria-hidden /> : null}{chip.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" aria-hidden />حدود {node.durationMinutes} دقیقه</span>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">{node.reason}</p>
                          {node.state === "in_progress" || node.state === "available" ? (
                            <div className="mt-2 max-w-xs"><Progress value={node.percent} label={`پیشرفت ${node.title}`} /></div>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          {!locked && node.state !== "completed" ? (
                            <SkipCourseButton slug={node.slug} skipped={node.state === "skipped"} />
                          ) : node.state === "completed" ? (
                            <Badge variant="success">تمام شد</Badge>
                          ) : (
                            <SkipCourseButton slug={node.slug} skipped={false} />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </TabsContent>
          ))}
        </Tabs>

        <Card className="h-fit p-5">
          <ActivePathSelect value={view.primaryPath?.definition.slug ?? null} paths={view.paths.map((p) => ({ slug: p.definition.slug, title: p.definition.title }))} />
          <div className="mt-5 border-t border-border pt-4 text-[11px] leading-6 text-muted-foreground">
            <p className="font-semibold text-foreground">چطور کار می‌کند؟</p>
            <ul className="mt-1.5 list-inside list-disc space-y-1">
              <li>قفل هر دوره با پیش‌نیازهای همان دوره مشخص می‌شود.</li>
              <li>«این را بلدم» دوره را رد می‌کند و پیش‌نیاز دوره‌های بعد را باز می‌کند — بدون امتیاز و بدون تیک تکمیل.</li>
              <li>پیشرفت از تعداد درس‌های واقعاً تکمیل‌شده حساب می‌شود.</li>
              <li>تصمیم‌گیری قطعی و توضیح‌پذیر است؛ Nova Path همین شواهد را به زبان ساده خلاصه می‌کند و قدم بعدی را با دلیل پیشنهاد می‌دهد.</li>
            </ul>
            <p className="mt-3">اطلاعات پروفایل یادگیری‌ات خصوصی است و از همین صفحه یا پروفایل قابل حذف است.</p>
            <Link href="/onboarding" className="mt-1 inline-block font-semibold text-primary hover:underline">مدیریت پروفایل یادگیری ←</Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
