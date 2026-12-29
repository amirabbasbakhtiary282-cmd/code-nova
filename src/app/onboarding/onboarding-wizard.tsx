"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, ListChecks, Sparkles, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import {
  deleteLearningProfileAction,
  saveOnboardingAction,
  scorePlacementAction,
  skipOnboardingAction,
  IDLE_ONBOARDING_STATE,
  IDLE_PLACEMENT_STATE,
} from "./actions";
import {
  GOAL_OPTIONS,
  INTEREST_OPTIONS,
  LEARNING_LEVELS,
  LEARNING_PATHS,
  LEVEL_LABEL,
  PLACEMENT_QUESTIONS,
} from "@/lib/learning-shared";
import type { LearningProfileRecord } from "@/server/repositories";

export function OnboardingWizard({ initial }: { initial: LearningProfileRecord | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [review, setReview] = useState(initial?.onboardingState === "completed");
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  const [selfLevel, setSelfLevel] = useState<string>(initial?.selfLevel ?? "unknown");
  const [confirmedLevel, setConfirmedLevel] = useState<string>(initial?.confirmedLevel ?? "beginner");
  const [goals, setGoals] = useState<string[]>(initial?.goals ?? []);
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [weeklyMinutes, setWeeklyMinutes] = useState<string>(initial?.weeklyMinutes ? String(initial.weeklyMinutes) : "");
  const [activePath, setActivePath] = useState<string>(initial?.activePath ?? "");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [placement, setPlacement] = useState<{ correct: number; total: number; level: string } | null>(
    initial?.placementLevel ? { correct: -1, total: PLACEMENT_QUESTIONS.length, level: initial.placementLevel } : null,
  );
  const [message, setMessage] = useState<{ variant: "success" | "error"; text: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  // Note: confirmedLevel is seeded from the profile at mount and updated in
  // runPlacement() right after the deterministic score comes back — no effect needed.

  const answeredCount = Object.keys(answers).length;

  const runSkip = () =>
    startTransition(async () => {
      const result = await skipOnboardingAction();
      if (result.status === "success") {
        router.push("/dashboard");
      } else {
        setMessage({ variant: "error", text: result.message });
      }
    });

  const runPlacement = () =>
    startTransition(async () => {
      const formData = new FormData();
      for (const question of PLACEMENT_QUESTIONS) {
        if (answers[question.id] !== undefined) formData.set(`q_${question.id}`, String(answers[question.id]));
      }
      const result = await scorePlacementAction(IDLE_PLACEMENT_STATE, formData);
      if (result.status === "error") {
        setMessage({ variant: "error", text: result.message });
        return;
      }
      const level = result.level ?? "beginner";
      setConfirmedLevel(level);
      setPlacement({ correct: result.correct, total: result.total, level });
      setStep(3);
    });

  const runSave = () =>
    startTransition(async () => {
      const formData = new FormData();
      formData.set("selfLevel", selfLevel);
      if (placement?.level) formData.set("placementLevel", placement.level);
      formData.set("confirmedLevel", confirmedLevel);
      goals.forEach((goal) => formData.append("goals", goal));
      interests.forEach((interest) => formData.append("interests", interest));
      if (weeklyMinutes) formData.set("weeklyMinutes", weeklyMinutes);
      if (activePath) formData.set("activePath", activePath);
      const result = await saveOnboardingAction(IDLE_ONBOARDING_STATE, formData);
      if (result.status === "success") {
        setMessage({ variant: "success", text: result.message });
        router.refresh();
      } else {
        setMessage({ variant: "error", text: result.message });
      }
    });

  const runDelete = () =>
    startTransition(async () => {
      const result = await deleteLearningProfileAction();
      if (result.status === "success") {
        setMessage({ variant: "success", text: result.message });
        router.push("/dashboard");
        router.refresh();
      } else {
        setMessage({ variant: "error", text: result.message });
      }
    });

  const toggleIn = (list: string[], value: string, max = 6): string[] =>
    list.includes(value) ? list.filter((item) => item !== value) : list.length >= max ? list : [...list, value];

  /* --------------------------- review mode --------------------------- */
  if (review && initial) {
    return (
      <main className="page-container page-container--narrow">
        <PageIntro
          eyebrow="پروفایل یادگیری"
          title="تنظیمات یادگیری تو"
          description="این اطلاعات فقط برای توست؛ هیچ‌کس — حتی مدیران — آن را نمی‌بیند. هر زمان خواستی می‌توانی ویرایشش کنی یا کاملاً پاکش کنی."
          actions={<ButtonLink href="/path" size="sm">مسیر یادگیری من</ButtonLink>}
        />
        {message ? <Alert variant={message.variant} className="mb-4">{message.text}</Alert> : null}
        <Card className="p-5 sm:p-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">سطح تأییدشده</dt>
              <dd className="mt-1 font-semibold">{LEVEL_LABEL[initial.confirmedLevel as keyof typeof LEVEL_LABEL] ?? initial.confirmedLevel}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">نتیجه‌ی آزمون تعیین سطح</dt>
              <dd className="mt-1 font-semibold">{initial.placementLevel ? LEVEL_LABEL[initial.placementLevel as keyof typeof LEVEL_LABEL] : "آزمون نداده‌ای"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">اهداف</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {initial.goals.length > 0
                  ? initial.goals.map((goal) => <Badge key={goal} variant="neutral">{GOAL_OPTIONS.find((g) => g.key === goal)?.label ?? goal}</Badge>)
                  : <span className="text-sm text-muted-foreground">ثبت نشده</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">علاقه‌ها</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {initial.interests.length > 0
                  ? initial.interests.map((interest) => <Badge key={interest} variant="neutral">{INTEREST_OPTIONS.find((i) => i.key === interest)?.label ?? interest}</Badge>)
                  : <span className="text-sm text-muted-foreground">ثبت نشده</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">زمان هفتگی</dt>
              <dd className="mt-1 font-semibold">{initial.weeklyMinutes ? `${initial.weeklyMinutes} دقیقه` : "مشخص نشده"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">مسیر اصلی</dt>
              <dd className="mt-1 font-semibold">{LEARNING_PATHS.find((p) => p.slug === initial.activePath)?.title ?? "خودکار (بر اساس پیشرفت)"}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button variant="outline" onClick={() => { setReview(false); setStep(1); }}>
              <ChevronRight className="h-4 w-4" aria-hidden /> ویرایش پروفایل
            </Button>
            {!deleteConfirm ? (
              <Button variant="ghost" className="text-error hover:text-error" onClick={() => setDeleteConfirm(true)}>
                <Trash2 className="h-4 w-4" aria-hidden /> حذف کامل پروفایل یادگیری
              </Button>
            ) : (
              <span className="flex flex-wrap items-center gap-2 rounded-[1.35rem] border border-error/30 bg-error/5 p-2">
                <span className="text-xs text-muted-foreground">سطح، اهداف، علاقه‌ها، نتیجه‌ی آزمون و ردشده‌ها پاک می‌شوند. پیشرفتت در درس‌ها نمی‌پرد.</span>
                <Button variant="danger" size="sm" loading={pending} onClick={runDelete}>بله، حذف کن</Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm(false)}>انصراف</Button>
              </span>
            )}
          </div>
        </Card>
      </main>
    );
  }

  /* --------------------------- wizard mode --------------------------- */
  return (
    <main className="page-container page-container--narrow">
      <PageIntro
        eyebrow="پروفایل یادگیری"
        title={step === 0 ? "مسیر یادگیری‌ات را شخصی کن" : `گام ${step} از ۳`}
        description="اختیاری است؛ هر زمان خواستی می‌توانی ردش کنی یا ویرایشش کنی. هیچ داده‌ای بدون اجازه‌ات عمومی نمی‌شود."
      />

      {message ? <Alert variant={message.variant} className="mb-4">{message.text}</Alert> : null}

      {step === 0 ? (
        <Card className="p-6 sm:p-8">
          <Sparkles className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="mt-3 text-lg font-extrabold">کدنوا با شناخت تو بهتر پیشنهاد می‌دهد</h2>
          <ul className="mt-4 space-y-2 text-sm leading-7 text-muted-foreground">
            <li>• با یک آزمون تعیین سطح (۱۲ سؤال چهارگزینه‌ای) نقطه‌ی شروعت مشخص می‌شود.</li>
            <li>• اهداف و علاقه‌هایت ثبت می‌شود تا مسیرها برایت مرتب شوند.</li>
            <li>• اطلاعات فقط نزد خودت می‌ماند؛ حتی مدیران هم آن را نمی‌بینند.</li>
            <li>• هر زمان می‌توانی از پروفایل ویرایش یا حذفشان کنی.</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => setStep(1)}>شروع <ChevronLeft className="h-4 w-4" aria-hidden /></Button>
            <Button variant="ghost" loading={pending} onClick={runSkip}>فعلاً نه</Button>
          </div>
        </Card>
      ) : null}

      {step === 1 ? (
        <Card className="p-6 sm:p-8">
          <ListChecks className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="mt-3 text-lg font-extrabold">خودت را در کدام سطح می‌بینی؟</h2>
          <div className="mt-4 grid gap-2" role="radiogroup" aria-label="سطح خودارزیابی">
            {[
              { value: "unknown", label: "نمی‌دانم — با آزمون مشخص شود" },
              { value: "beginner", label: "مبتدی — تازه شروع کرده‌ام" },
              { value: "intermediate", label: "متوسط — پروژه‌های کوچک ساخته‌ام" },
              { value: "advanced", label: "پیشرفته — تجربه‌ی جدی دارم" },
            ].map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-3 rounded-[1.35rem] border border-border p-3 text-sm hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                <input type="radio" name="selfLevel" value={option.value} checked={selfLevel === option.value} onChange={() => setSelfLevel(option.value)} className="h-4 w-4 accent-[var(--color-primary,#f59e0b)]" />
                {option.label}
              </label>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => setStep(2)}>ادامه <ChevronLeft className="h-4 w-4" aria-hidden /></Button>
            <Button variant="ghost" loading={pending} onClick={runSkip}>رد کردن فعلاً</Button>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="p-6 sm:p-8">
          <ClipboardList className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="mt-3 text-lg font-extrabold">آزمون تعیین سطح</h2>
          <p className="mt-1 text-sm text-muted-foreground">۱۲ سؤال کوتاه؛ پاسخ‌ها فقط برای امتیازدهی همین آزمون استفاده می‌شوند. {answeredCount} از {PLACEMENT_QUESTIONS.length} پاسخ داده شد.</p>
          <div className="mt-5 space-y-5">
            {PLACEMENT_QUESTIONS.map((question, index) => (
              <fieldset key={question.id} className="rounded-[1.35rem] border border-border p-4">
                <legend className="px-1 text-sm font-semibold">{index + 1}. {question.prompt}</legend>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {question.options.map((option, optionIndex) => (
                    <label key={optionIndex} className="flex cursor-pointer items-start gap-2 rounded-[1.1rem] border border-transparent p-2 text-sm hover:border-border has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                      <input
                        type="radio"
                        name={`q_${question.id}`}
                        value={optionIndex}
                        checked={answers[question.id] === optionIndex}
                        onChange={() => setAnswers((prev) => ({ ...prev, [question.id]: optionIndex }))}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-primary,#f59e0b)]"
                      />
                      <span dir={question.topic === "js" ? "ltr" : undefined}>{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button loading={pending} onClick={runPlacement}>محاسبه‌ی سطح</Button>
            <Button variant="ghost" onClick={() => { setPlacement(null); setStep(3); }}>رد کردن آزمون</Button>
          </div>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card className="p-6 sm:p-8">
          <CheckCircle2 className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="mt-3 text-lg font-extrabold">هدف و مسیر</h2>
          {placement && placement.correct >= 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">نتیجه‌ی آزمون: {placement.correct} از {placement.total} پاسخ درست → سطح پیشنهادی: <strong>{LEVEL_LABEL[placement.level as keyof typeof LEVEL_LABEL] ?? placement.level}</strong>. خودت تصمیم بگیر:</p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">سطح تأییدشده را خودت انتخاب کن (می‌توانی بعداً هم تغییرش بدهی):</p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1.5 block font-semibold">سطح تأییدشده</span>
              <select className="field w-full" value={confirmedLevel} onChange={(e) => setConfirmedLevel(e.target.value)}>
                {LEARNING_LEVELS.map((level) => <option key={level} value={level}>{LEVEL_LABEL[level as keyof typeof LEVEL_LABEL]}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1.5 block font-semibold">زمان هفتگی (اختیاری)</span>
              <select className="field w-full" value={weeklyMinutes} onChange={(e) => setWeeklyMinutes(e.target.value)}>
                <option value="">مشخص نشده</option>
                <option value="60">حدود ۱ ساعت</option>
                <option value="180">حدود ۳ ساعت</option>
                <option value="300">حدود ۵ ساعت</option>
                <option value="600">حدود ۱۰ ساعت</option>
                <option value="900">بیشتر از ۱۰ ساعت</option>
              </select>
            </label>
          </div>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">هدفت چیست؟ (چند گزینه مجاز)</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {GOAL_OPTIONS.map((goal) => {
                const active = goals.includes(goal.key);
                return (
                  <button key={goal.key} type="button" aria-pressed={active} onClick={() => setGoals((prev) => toggleIn(prev, goal.key))}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${active ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    {goal.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">به چه حوزه‌هایی علاقه داری؟ (چند گزینه مجاز)</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => {
                const active = interests.includes(interest.key);
                return (
                  <button key={interest.key} type="button" aria-pressed={active} onClick={() => setInterests((prev) => toggleIn(prev, interest.key))}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${active ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    {interest.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="mt-5 block text-sm">
            <span className="mb-1.5 block font-semibold">مسیر اصلی (اختیاری)</span>
            <select className="field w-full" value={activePath} onChange={(e) => setActivePath(e.target.value)}>
              <option value="">خودکار — بر اساس پیشرفتم پیشنهاد بده</option>
              {LEARNING_PATHS.map((path) => <option key={path.slug} value={path.slug}>{path.title}</option>)}
            </select>
          </label>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button loading={pending} onClick={runSave}>ذخیره و رفتن به مسیر <ChevronLeft className="h-4 w-4" aria-hidden /></Button>
            <Button variant="ghost" onClick={() => setStep(2)}>برگشت</Button>
          </div>
        </Card>
      ) : null}

      {message?.variant === "success" ? (
        <div className="mt-4"><ButtonLink href="/path">رفتن به مسیر یادگیری →</ButtonLink></div>
      ) : null}
    </main>
  );
}
