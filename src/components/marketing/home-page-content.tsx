"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Clock3, Code2, Rocket, Sparkles, Target, Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { BrandMark } from "@/components/layout/brand";
import MonacoEditor from "@/components/editor/monaco-editor";
import { lessonExercises, lessonsByCourse } from "@/content/courses";
import type { Course } from "@/types";

const heroCode = "<h1>سلام کدنوا</h1>\n<p>اولین قدم برنامه‌نویسی را بردار.</p>";
const heroPreview = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>body{font-family:Tahoma,sans-serif;padding:20px;background:#f8fafc;color:#172554}h1{color:#2563eb;margin-top:0}</style></head><body>${heroCode}</body></html>`;

const languageLabels: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
  react: "React",
  git: "Git",
  typescript: "TypeScript",
  nodejs: "Node.js",
  python: "Python",
  sql: "SQL",
  algorithms: "الگوریتم",
};

export function HomePageContent({ courses }: { courses: Course[] }) {
  const [labCode, setLabCode] = useState("<h2>CodeNova Lab</h2>\n<p>اینجا کد خودت را تست کن.</p>");
  const [labPreview, setLabPreview] = useState(labCode);

  // Keep the heavy editor out of the initial bundle until the real demo is
  // close to the viewport. The placeholder has the same height as the editor.
  const labDemoRef = useRef<HTMLDivElement | null>(null);
  const [labDemoReady, setLabDemoReady] = useState(false);
  useEffect(() => {
    const element = labDemoRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setLabDemoReady(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setLabDemoReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: "500px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setLabPreview(labCode), 420);
    return () => window.clearTimeout(timer);
  }, [labCode]);

  const totalLessons = Object.values(lessonsByCourse).reduce((sum, list) => sum + list.length, 0);
  const stats = [
    { title: "درس واقعی", value: totalLessons, icon: BookOpen },
    { title: "دوره کامل", value: courses.length, icon: Workflow },
    { title: "تمرین", value: lessonExercises.length, icon: Code2 },
    { title: "دسترسی", value: "24/7", icon: Clock3 },
  ];
  const heroPreviewDoc = useMemo(() => heroPreview, []);

  return (
    <main className="overflow-hidden">
      <section className="page-container pt-10 sm:pt-14 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.04fr_.96fr] lg:gap-14">
          <div>
            <p className="eyebrow"><Sparkles className="h-4 w-4" aria-hidden /> پلتفرم فارسی آموزش برنامه‌نویسی</p>
            <h1 className="max-w-2xl text-[clamp(2.35rem,6vw,4.8rem)] font-black leading-[1.25] tracking-[-0.035em] text-foreground">
              برنامه‌نویسی را <span className="text-primary">واقعی</span> یاد بگیر
            </h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
              از مفهوم تا نوشتن کد، دیدن خطا، اصلاح آن و اثبات یادگیری با تمرین — همه در یک محیط فارسی و یکپارچه.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">شروع رایگان</ButtonLink>
              <ButtonLink href="/lab" size="lg" variant="outline">امتحان آزمایشگاه</ButtonLink>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-success" /> پیشرفت محلی و همگام</span>
              <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-primary" /> محتوای فارسی و عملی</span>
            </div>
          </div>

          <div className="gradient-card relative min-w-0 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandMark size={42} />
                <div>
                  <p className="text-sm font-bold text-foreground">یادگیری تعاملی</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">کد، خروجی و پیشرفت در یک قاب</p>
                </div>
              </div>
              <Badge variant="primary">Live</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="code-panel min-w-0" dir="ltr">
                <div className="code-panel__header"><span>index.html</span><span>HTML</span></div>
                <pre className="min-h-44 whitespace-pre-wrap">{heroCode}</pre>
              </div>
              <div className="preview-panel min-w-0">
                <div className="preview-panel__header" dir="ltr"><span>Live Preview</span><span>●</span></div>
                <iframe title="hero-preview" className="h-44" sandbox="allow-scripts" srcDoc={heroPreviewDoc} />
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-surface/80 px-3 py-2 text-xs text-success">نمونه واقعی — درس و خروجی</div>
              <div className="rounded-xl border border-border bg-surface/80 px-3 py-2 text-xs text-muted-foreground">پیشرفت تو از فعالیت واقعی ساخته می‌شود</div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-container pt-0" aria-label="آمار محتوای کدنوا">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <Card key={stat.title} className="flex items-center gap-4 p-4 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><stat.icon className="h-5 w-5" aria-hidden /></span>
              <div>
                <p className="text-xs text-muted-foreground">{stat.title}</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">{stat.value}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="page-container">
        <div className="section-heading">
          <div>
            <p className="eyebrow">مسیر روشن یادگیری</p>
            <h2 className="section-title">از اولین مفهوم تا حل مسئله</h2>
            <p className="section-description">هر مرحله را با یک عمل واقعی ادامه بده؛ نه فقط با خواندن.</p>
          </div>
          <ButtonLink href="/courses" variant="ghost" size="sm">همه دوره‌ها</ButtonLink>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { step: "01", title: "مفهوم را یاد بگیر", description: "درس‌های کوتاه فارسی با مثال، پیش‌نیاز و نکات کلیدی.", href: "/courses", icon: BookOpen },
            { step: "02", title: "کد را اجرا کن", description: "HTML، CSS و JavaScript را در آزمایشگاه مرورگر امتحان کن.", href: "/lab", icon: Code2 },
            { step: "03", title: "پیشرفت را ببین", description: "تمرین، آزمون، یادداشت و نشانه‌ها را در یک داشبورد دنبال کن.", href: "/dashboard", icon: Target },
          ].map((item) => (
            <Link key={item.step} href={item.href} className="surface-card group block p-5 transition-colors hover:border-primary/40 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary" dir="ltr">{item.step}</span>
                <item.icon className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden />
              </div>
              <h3 className="mt-5 text-lg font-bold text-foreground">{item.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="page-container">
        <div className="section-heading">
          <div>
            <p className="eyebrow">انتخاب مسیر</p>
            <h2 className="section-title">دوره‌ای که به آن نیاز داری</h2>
            <p className="section-description">از پایه‌های وب شروع کن و مسیرت را به سمت backend و الگوریتم ادامه بده.</p>
          </div>
          <ButtonLink href="/courses" variant="outline" size="sm">مشاهده کاتالوگ</ButtonLink>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {courses.map((course) => (
            <Link key={course.id} href={`/courses/${course.slug}`} className="surface-card group flex h-full flex-col p-5 transition-colors hover:border-primary/40 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <Badge variant="primary">{languageLabels[course.language] ?? course.language}</Badge>
                <span className="text-xs text-muted-foreground">{course.lessonCount} درس</span>
              </div>
              <h3 className="mt-5 text-xl font-bold text-foreground">{course.title}</h3>
              <p className="mt-3 line-clamp-3 text-sm leading-7 text-muted-foreground">{course.description}</p>
              <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs">
                <span className="text-muted-foreground">{course.durationMinutes} دقیقه</span>
                <span className="font-semibold text-primary">شروع دوره ←</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="page-container" aria-labelledby="why-codenova">
        <div className="section-heading">
          <div>
            <p className="eyebrow">چرا کدنوا؟</p>
            <h2 id="why-codenova" className="section-title">یادگیری واقعی، در یک مسیر منسجم</h2>
            <p className="section-description">هر بخش برای تمرین، بازخورد و ادامه مسیر طراحی شده است.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            { title: "یادگیری پیوسته", description: "از مفهوم تا تمرین در یک مسیر واقعی.", icon: Workflow },
            { title: "آزمایشگاه واقعی", description: "کد بنویس و نتیجه را همان لحظه ببین.", icon: Code2 },
            { title: "محتوای فارسی", description: "بدون نیاز به ترجمه منابع پراکنده.", icon: BookOpen },
            { title: "پیشرفت شفاف", description: "دقیق بدان در چه مرحله‌ای هستی.", icon: Target },
          ].map((item) => (
            <Card key={item.title} className="p-5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <item.icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">{item.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="page-container" ref={labDemoRef}>
        <div className="surface-card surface-card--raised overflow-hidden p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow"><Code2 className="h-4 w-4" aria-hidden /> آزمایشگاه کد</p>
              <h2 className="section-title">کد را همین‌جا بنویس و اجرا کن</h2>
              <p className="section-description">دموی زنده: ادیتور و پیش‌نمایش واقعاً به هم وصل‌اند.</p>
            </div>
            <ButtonLink href="/lab" variant="outline" size="sm">رفتن به آزمایشگاه</ButtonLink>
          </div>
          <div className="mt-6 grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="code-panel min-w-0" dir="ltr">
              <div className="code-panel__header"><span>playground.html</span><span>HTML</span></div>
              <div className="h-[300px] min-w-0">
                {labDemoReady ? (
                  <MonacoEditor
                    language="html"
                    value={labCode}
                    onChange={(value) => setLabCode(value ?? "")}
                    theme="vs-dark"
                    options={{ minimap: { enabled: false }, fontSize: 13, fontFamily: "var(--font-mono)", automaticLayout: true }}
                  />
                ) : (
                  <pre aria-hidden="true" className="h-full overflow-hidden whitespace-pre-wrap">{labCode}</pre>
                )}
              </div>
            </div>
            <div className="preview-panel min-w-0">
              <div className="preview-panel__header" dir="ltr"><span>Preview</span><span>Live</span></div>
              <iframe title="landing-lab-preview" sandbox="allow-scripts" className="h-[300px] w-full" srcDoc={labPreview} />
            </div>
          </div>
        </div>
      </section>

      <section className="page-container pb-4">
        <div className="gradient-card px-6 py-10 text-center sm:px-10 sm:py-12">
          <Rocket className="mx-auto h-8 w-8 text-primary" aria-hidden />
          <h2 className="mt-4 text-2xl font-black text-foreground sm:text-3xl">آماده‌ای شروع کنی؟</h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-muted-foreground">همین حالا اولین درس را رایگان ببین و مسیر یادگیری خودت را بساز.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/register" size="lg">شروع رایگان</ButtonLink>
            <ButtonLink href="/courses" size="lg" variant="outline">مرور دوره‌ها</ButtonLink>
          </div>
        </div>
      </section>
    </main>
  );
}
