"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { AlertTriangle, CheckCircle2, Compass, HelpCircle, Lightbulb, ListChecks, Sparkles } from "lucide-react";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PersonalPanel } from "@/components/learning/personal-panel";
import { NovaPanel } from "@/components/nova/nova-panel";
import { QuizPanel } from "@/components/learning/quiz-panel";
import { exercisesOf, exerciseHrefFor, exerciseSlugFor, isBrowserRunnerLanguage } from "@/content/courses";
import { useCourseProgress, useLessonProgress, useLessonStarted } from "@/features/progress/hooks";
import { escapeClosingScriptTag, escapeClosingStyleTag } from "@/features/lab/srcdoc";
import type { Lesson, LessonCodeExample, LessonExercise, PublicQuizQuestion } from "@/types";

interface LessonViewClientProps {
  courseSlug: string;
  courseTitle: string;
  lesson: Lesson;
  allLessons: Lesson[];
  nextLessonSlug?: string;
  runnerAvailable: boolean;
  nextCourseSlug?: string;
  nextCourseTitle?: string;
  relatedLesson?: Lesson;
  relatedCourseSlug?: string;
  quizQuestions: PublicQuizQuestion[];
}

function buildPreviewDoc(example: LessonCodeExample) {
  if (example.language === "html") return example.outputPreview ?? example.code;
  if (example.language === "css") {
    const fixture = example.previewHtml ?? "<div class='card'>نمونه خروجی CSS</div>";
    const safeCss = escapeClosingStyleTag(example.code);
    return `<!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><style>${safeCss}</style></head><body>${fixture}</body></html>`;
  }
  const safeCode = escapeClosingScriptTag(example.code);
  const fixture = example.previewHtml ?? "";
  return `<!doctype html><html lang='fa' dir='rtl'><body>${fixture}<h3>خروجی کنسول</h3><pre id='out'></pre><script>const oldLog = console.log;const formatLogValue=(value)=>{if(typeof value==='string')return value;if(value===undefined)return 'undefined';try{const json=JSON.stringify(value);return json===undefined?String(value):json;}catch{return String(value);}};console.log=(...args)=>{document.getElementById('out').textContent += args.map(formatLogValue).join(' ') + '\\n';oldLog(...args);};${safeCode}</script></body></html>`;
}

function CodeExampleCard({ example, lessonSlug, fallbackTitle, canRun }: { example: LessonCodeExample; lessonSlug: string; fallbackTitle: string; canRun: boolean }) {
  const previewDoc = useMemo(() => (canRun ? buildPreviewDoc(example) : ""), [canRun, example]);
  const [runId, setRunId] = useState(0);
  const languageLabel = example.language.toUpperCase();

  return (
    <Card className="mt-8 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <CardTitle>{example.caption ?? fallbackTitle}</CardTitle>
        <Badge variant="neutral">{languageLabel}</Badge>
        {!canRun ? <Badge variant="warning">نمایش کد</Badge> : null}
      </div>
      <div className={`mt-4 grid min-w-0 gap-4 ${canRun ? "lg:grid-cols-2" : ""}`}>
        <div className="code-panel min-w-0" dir="ltr">
          <div className="code-panel__header"><span>{example.language.toUpperCase()}</span><span>Read only</span></div>
          <pre tabIndex={0} aria-label={`کد مثال: ${example.language.toUpperCase()}`} className="h-72 min-w-0 whitespace-pre-wrap"><code>{example.code}</code></pre>
        </div>
        {canRun ? (
          <div className="preview-panel min-w-0">
            <div className="preview-panel__header" dir="ltr"><span>Output</span><Button size="sm" variant="outline" onClick={() => setRunId((id) => id + 1)}>اجرا</Button></div>
            <iframe key={runId} title={`پیش‌نمایش مثال ${lessonSlug}`} className="h-60 w-full" sandbox="allow-scripts" srcDoc={previewDoc} />
          </div>
        ) : null}
      </div>
      {canRun && example.expectedOutput ? (
        <div className="mt-3 rounded-[1.35rem] border border-border bg-surface-elevated p-3">
          <p className="text-xs font-semibold text-muted-foreground">خروجی قابل‌استنتاج از این مثال</p>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-foreground" dir="auto">{example.expectedOutput}</pre>
        </div>
      ) : null}
    </Card>
  );
}

function ExerciseBlock({ exercise, index, courseSlug, lessonSlug, runnerAvailable }: { exercise: LessonExercise; index: number; courseSlug: string; lessonSlug: string; runnerAvailable: boolean }) {
  const labSlug = exerciseSlugFor(courseSlug, lessonSlug, index);
  const isChallenge = exercise.difficulty === "challenge";
  const canRun = runnerAvailable;
  const href = exerciseHrefFor({ runnerAvailable: canRun, slug: labSlug, courseSlug, lessonSlug });

  return (
    <div id={labSlug} className="scroll-mt-24 rounded-[1.35rem] border border-border bg-surface-elevated/45 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={isChallenge ? "warning" : "info"}>{isChallenge ? "چالش ترکیبی" : "تمرین ساده"}</Badge>
        <h3 className="text-sm font-bold text-foreground">{exercise.title}</h3>
      </div>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">{exercise.description}</p>
      {exercise.starterCode ? (
        <div className="code-panel mt-4 p-3 text-xs" dir="ltr"><pre className="whitespace-pre-wrap">{exercise.starterCode}</pre></div>
      ) : null}
      <p className="mt-3 text-xs leading-6 text-info">راهنمای بررسی: {exercise.expectedHint}</p>
      <ol className="mt-3 list-decimal space-y-2 pr-5 text-xs leading-6 text-muted-foreground">{exercise.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      {exercise.hint ? <p className="mt-2 text-xs leading-6 text-warning">راهنمای تکمیلی: {exercise.hint}</p> : null}
      {canRun ? <ButtonLink href={href} size="sm" variant="outline" className="mt-4">حل تمرین در آزمایشگاه مرورگر ←</ButtonLink> : <p className="mt-3 text-xs text-muted-foreground">کد این تمرین برای مطالعه است؛ Runner این زبان در دسترس نیست.</p>}
    </div>
  );
}

export function LessonViewClient({ courseSlug, courseTitle, lesson, allLessons, nextLessonSlug, runnerAvailable, nextCourseSlug, nextCourseTitle, relatedLesson, relatedCourseSlug, quizQuestions }: LessonViewClientProps) {
  const lessonProgress = useLessonProgress(courseSlug, lesson.slug);
  const { start } = useLessonStarted(courseSlug, lesson.slug);
  useEffect(() => { start(); }, [start]);
  const courseProgress = useCourseProgress(courseSlug, allLessons.map((item) => item.slug));
  const exercises = useMemo(() => exercisesOf(lesson), [lesson]);
  const nextLesson = useMemo(() => (nextLessonSlug ? allLessons.find((item) => item.slug === nextLessonSlug) : undefined), [allLessons, nextLessonSlug]);

  return (
    <main className="page-container page-container--narrow">
      <Breadcrumb items={[{ href: "/courses", label: "دوره‌ها" }, { href: `/courses/${courseSlug}`, label: courseTitle }, { label: lesson.title }]} />

      <section className="gradient-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">درس {lesson.order}</Badge>
            <Badge variant="neutral">{lesson.durationMinutes} دقیقه</Badge>
            {lessonProgress.completed ? <Badge variant="success" className="gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> قبلاً کامل شده</Badge> : <Badge variant="info">در حال یادگیری</Badge>}
          </div>
          <Link href={`/courses/${courseSlug}`} className="text-xs text-primary hover:underline">بازگشت به دوره ←</Link>
        </div>
        <h1 className="page-title mt-4">{lesson.title}</h1>
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>پیشرفت دوره</span><span>{courseProgress.percent}%</span></div>
          <Progress value={courseProgress.percent} label={`پیشرفت دوره ${courseTitle}`} />
        </div>
      </section>

      {lesson.whyItMatters ? (
        <Card className="mt-6 border-info/30 bg-info/5">
          <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-info" aria-hidden /> چرا این درس را یاد می‌گیریم؟</CardTitle>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">{lesson.whyItMatters}</p>
        </Card>
      ) : null}

      {lesson.prerequisites ? <p className="mt-4 flex items-start gap-2 rounded-[1.35rem] border border-border bg-surface/60 p-4 text-xs leading-6 text-muted-foreground"><Compass className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span>پیش‌نیاز: {lesson.prerequisites}</span></p> : null}

      <article className="lesson-prose mt-6"><ReactMarkdown>{lesson.content}</ReactMarkdown></article>

      <CodeExampleCard example={lesson.codeExample} lessonSlug={lesson.slug} fallbackTitle={`مثال کد (${lesson.codeExample.language.toUpperCase()})`} canRun={runnerAvailable && isBrowserRunnerLanguage(lesson.codeExample.language)} />
      {lesson.secondCodeExample ? <CodeExampleCard example={lesson.secondCodeExample} lessonSlug={`${lesson.slug}-b`} fallbackTitle="مثال متوسط" canRun={runnerAvailable && isBrowserRunnerLanguage(lesson.secondCodeExample.language)} /> : null}

      {lesson.mistakes && lesson.mistakes.length > 0 ? (
        <Card className="mt-8 border-error/25">
          <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-error" aria-hidden /> اشتباهات رایج</CardTitle>
          <div className="mt-4 space-y-3">
            {lesson.mistakes.map((item) => (
              <div key={item.mistake} className="rounded-[1.35rem] border border-border bg-surface-elevated p-4">
                <p className="text-sm font-semibold text-foreground">{item.mistake}</p>
                <p className="mt-2 text-xs leading-6 text-muted-foreground"><span className="text-error">چرا اشتباه است؟</span> {item.why}</p>
                <p className="mt-2 text-xs leading-6 text-muted-foreground"><span className="text-success">راه‌حل:</span> {item.fix}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="mt-8">
        <CardTitle className="flex items-center gap-2"><ListChecks className="h-4 w-4 text-primary" aria-hidden /> نکات کلیدی</CardTitle>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{lesson.keyPoints.map((point) => <div key={point} className="rounded-[1.35rem] border border-border bg-surface-elevated p-4 text-sm leading-7 text-muted-foreground">{point}</div>)}</div>
      </Card>

      {exercises.length > 0 ? (
        <Card className="mt-8">
          <CardTitle>تمرین‌های درس ({exercises.length})</CardTitle>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">اول تمرین ساده را حل کن، بعد سراغ چالش برو. راهنمایی‌ها عمداً جواب کامل نمی‌دهند — {runnerAvailable && isBrowserRunnerLanguage(lesson.codeExample.language) ? "کد را در آزمایشگاه مرورگر اجرا کن." : "کدها در این نسخه فقط برای مطالعه نمایش داده می‌شوند."}</p>
          <div className="mt-4 space-y-4">{exercises.map((exercise, index) => <ExerciseBlock key={exerciseSlugFor(courseSlug, lesson.slug, index)} exercise={exercise} index={index} courseSlug={courseSlug} lessonSlug={lesson.slug} runnerAvailable={runnerAvailable && isBrowserRunnerLanguage(lesson.codeExample.language)} />)}</div>
        </Card>
      ) : null}

      {lesson.summary ? (
        <Card className="mt-8 border-success/25 bg-success/5">
          <CardTitle>جمع‌بندی درس</CardTitle>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">{lesson.summary}</p>
          {lesson.nextLessonHint ? <p className="mt-3 border-t border-border pt-3 text-xs leading-6 text-info">{nextLesson ? `در درس بعد («${nextLesson.title}»): ` : nextCourseSlug ? `پس از پایان این دوره («${nextCourseTitle ?? nextCourseSlug}»): ` : "پایان دوره: "}{lesson.nextLessonHint}</p> : null}
        </Card>
      ) : null}

      {quizQuestions.length > 0 ? <QuizPanel quizType="lesson" courseSlug={courseSlug} lessonSlug={lesson.slug} questions={quizQuestions} /> : null}
      <PersonalPanel courseSlug={courseSlug} lessonSlug={lesson.slug} />
      <NovaPanel courseSlug={courseSlug} lessonSlug={lesson.slug} />

      {lesson.stuckHints && lesson.stuckHints.length > 0 ? (
        <Card className="mt-8 border-warning/25 bg-warning/5">
          <CardTitle className="flex items-center gap-2"><HelpCircle className="h-4 w-4 text-warning" aria-hidden /> اگر گیر کردی</CardTitle>
          <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-muted-foreground">{lesson.stuckHints.map((hint) => <li key={hint}>{hint}</li>)}</ul>
          {relatedLesson ? <Link href={`/learn/${relatedCourseSlug ?? courseSlug}/${relatedLesson.slug}`} className="mt-4 inline-flex items-center gap-1 text-sm text-primary"><Lightbulb className="h-4 w-4" aria-hidden /> مرور درس مرتبط: {relatedLesson.title}</Link> : null}
        </Card>
      ) : null}

      {!lessonProgress.completed ? <Alert variant="warning" className="mt-6">{nextLessonSlug ? "برای فعال شدن درس بعدی، این درس را کامل‌شده علامت بزن." : "برای ثبت پایان دوره و ادامه مسیر، این درس را کامل‌شده علامت بزن."}</Alert> : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={lessonProgress.markComplete} disabled={lessonProgress.completed}>{lessonProgress.completed ? "این درس کامل شده" : "این درس را کامل کردم"}</Button>
          <ButtonLink href={`/courses/${courseSlug}`} variant="ghost">بازگشت به دوره</ButtonLink>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {nextLessonSlug ? (lessonProgress.completed ? <ButtonLink href={`/learn/${courseSlug}/${nextLessonSlug}`}>درس بعدی</ButtonLink> : <Button disabled title="ابتدا این درس را کامل کن">درس بعدی</Button>) : (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={lessonProgress.completed ? "success" : "warning"}>{lessonProgress.completed ? "پایان این دوره" : "آخرین درس این دوره"}</Badge>
              {nextCourseSlug ? (lessonProgress.completed ? <ButtonLink href={`/courses/${nextCourseSlug}`}>شروع دوره بعد: {nextCourseTitle ?? nextCourseSlug}</ButtonLink> : <Button disabled title="ابتدا آخرین درس این دوره را کامل کن">شروع دوره بعد</Button>) : <ButtonLink href={`/courses/${courseSlug}`} variant="outline">بازگشت به دوره</ButtonLink>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
