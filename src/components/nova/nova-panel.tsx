"use client";

import Link from "next/link";
import { useState } from "react";
import { Bot, CheckCircle2, Loader2, Send, Sparkles, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { NovaIntent, NovaResponse } from "@/server/ai/types";

interface QuizOptionView {
  id: string;
  text: string;
}
interface QuizQuestionView {
  question: string;
  options: QuizOptionView[];
  level: string;
  sourceTopic: string;
  needsReview?: boolean;
}
interface CodeFindingView {
  severity: "info" | "warning" | "critical";
  message: string;
  suggestion?: string;
}

interface ModeDef {
  intent: NovaIntent;
  label: string;
  hint: string;
  needsInput: boolean;
  inputLabel?: string;
  placeholder?: string;
  codeInput?: boolean;
}

const MODES: ModeDef[] = [
  {
    intent: "tutor.answer",
    label: "پرسش از درس",
    hint: "پاسخ بر اساس محتوای همین درس و پایگاه دانش کدنوا ساخته می‌شود.",
    needsInput: true,
    inputLabel: "سؤالت دربارهٔ این درس",
    placeholder: "مثلاً: چرا const را نمی‌توان دوباره انتساب داد؟",
  },
  {
    intent: "tutor.hint",
    label: "راهنمایی مرحله‌ای",
    hint: "راهنمایی‌ها مرحله‌به‌مرحله‌اند و جواب نهایی تمرین را فوری لو نمی‌دهند.",
    needsInput: false,
  },
  {
    intent: "quiz.generate",
    label: "سؤال تمرینی",
    hint: "یک سؤال چهارگزینه‌ای از نکات کلیدی همین درس ساخته می‌شود؛ گزینه را انتخاب کن تا توضیحش را ببینی.",
    needsInput: false,
  },
  {
    intent: "code.analyzeError",
    label: "تحلیل خطا",
    hint: "متن خطا (و در صورت نیاز کد پیرامونش) را بفرست تا علت و راه‌حلش را ببینی.",
    needsInput: true,
    inputLabel: "متن خطا",
    placeholder: "TypeError: Cannot read properties of undefined …",
    codeInput: true,
  },
  {
    intent: "code.review",
    label: "بررسی کد",
    hint: "کد را می‌فرستی و Nova Code الگوهای پرخطر و بهبودهای خوانایی را گزارش می‌کند.",
    needsInput: true,
    inputLabel: "کد تو",
    placeholder: "function example() { … }",
    codeInput: true,
  },
  {
    intent: "tutor.levels",
    label: "توضیح سه‌سطحی",
    hint: "یک مفهوم در سه سطح ساده، استاندارد و پیشرفته — فقط از محتوای تأییدشدهٔ درس/کتابخانهٔ کدنوا.",
    needsInput: true,
    inputLabel: "موضوع یا مفهوم",
    placeholder: "مثلاً: تابع فاقد‌نام (arrow function) یا «حلقه»",
  },
  {
    intent: "tutor.search",
    label: "جست‌وجو در کدنوا",
    hint: "در درس‌ها، تمرین‌ها، مفاهیم و مقاله‌های کدنوا جست‌وجو می‌کند و مرتبط‌ترین‌ها را با امتیاز ارتباط نشان می‌دهد.",
    needsInput: true,
    inputLabel: "چیزی که دنبالش هستی",
    placeholder: "مثلاً: تورفتگی پایتون یا «انتخاب بین PostgreSQL و SQLite»",
  },
  {
    intent: "code.complexity",
    label: "پیچیدگی و خوانایی کد",
    hint: "طول کد، عمق تودرتویی و شاخص تصمیم را می‌شمارد و امتیاز خوانایی شفاف (با دفتر جریمه‌ها) می‌دهد. کد اجرا نمی‌شود.",
    needsInput: true,
    inputLabel: "کد تو",
    placeholder: "function example() {\n  if (…) { for (…) { … } }\n}",
    codeInput: true,
  },
  {
    intent: "code.optimize",
    label: "بهینه‌سازی کد",
    hint: "الگوهای ناکارآمد مثل جست‌وجو در حلقه را پیدا و جایگزین کارآمد پیشنهاد می‌کند.",
    needsInput: true,
    inputLabel: "کد تو",
    placeholder: "const x = …",
    codeInput: true,
  },
  {
    intent: "path.weak",
    label: "موضوعات ضعیف من",
    hint: "از پاسخ‌های واقعی آزمون‌هایت موضوعاتی که بیشتر اشتباه کرده‌ای را جدا می‌کند. اگر داده‌ای نباشد، صادقانه می‌گوید.",
    needsInput: false,
  },
  {
    intent: "quiz.mistakes",
    label: "اشتباهات تکرارشونده",
    hint: "الگوی اشتباه‌های تکرارشونده در آزمون‌های ثبت‌شده‌ات را نشان می‌دهد تا همان را مرور کنی.",
    needsInput: false,
  },
  {
    intent: "path.next",
    label: "قدم بعدی من",
    hint: "بر اساس پیشرفت واقعی‌ات و مسیر انتخابی‌ات پیشنهاد می‌شود — با دلیل.",
    needsInput: false,
  },
  {
    intent: "insights.analyze",
    label: "تحلیل پیشرفت من",
    hint: "فقط از داده‌های واقعی پیشرفت و آزمون‌هایت محاسبه می‌شود؛ اگر داده کم باشد، صریح می‌گوید.",
    needsInput: false,
  },
];

const NO_INPUT_INTENTS = new Set<string>([
  "path.next", "insights.analyze", "quiz.generate", "tutor.hint", "path.weak", "quiz.mistakes",
]);

const CODE_ONLY_INTENTS = new Set<string>(["code.review", "code.optimize", "code.complexity"]);

interface NovaPanelProps {
  courseSlug?: string;
  lessonSlug?: string;
  /** Preselect a tool mode (used by the standalone /nova hub via ?tool=). */
  initialIntent?: NovaIntent;
  /** Prefilled question from global search (?q=) — user still presses send. */
  initialQuery?: string;
  /** Standalone hub rendering: copy speaks about the whole catalog, not one lesson. */
  standalone?: boolean;
}

export function NovaPanel({ courseSlug, lessonSlug, initialIntent, initialQuery, standalone = false }: NovaPanelProps) {
  const [mode, setMode] = useState<ModeDef>(
    () => MODES.find((m) => m.intent === initialIntent) ?? MODES[0],
  );
  const [input, setInput] = useState(() => (initialQuery ?? "").trim().slice(0, 500));
  const [codeInput, setCodeInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [quotaNote, setQuotaNote] = useState<string | null>(null);
  const [response, setResponse] = useState<NovaResponse | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestionView | null>(null);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizExplanation, setQuizExplanation] = useState<string | null>(null);
  const [hintStep, setHintStep] = useState(1);

  async function callNova(payload: Record<string, unknown>): Promise<NovaResponse | null> {
    setError(null);
    setNeedsLogin(false);
    setLoading(true);
    try {
      const res = await fetch("/api/nova", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok: true; response: NovaResponse; quota?: { remainingToday: number } }
        | { ok: false; error?: string; quota?: { remainingToday: number } }
        | null;
      if (res.status === 401) {
        setNeedsLogin(true);
        return null;
      }
      if (res.status === 429) {
        setQuotaNote("به سقف مصرف امروز/دقیقهٔ Nova AI رسیدی؛ کمی بعد دوباره تلاش کن.");
        setError("مصرف Nova AI برای این بازه تمام شده است.");
        return null;
      }
      if (!res.ok || !data?.ok) {
        setError("پاسخی دریافت نشد. چند لحظه دیگر دوباره تلاش کن.");
        return null;
      }
      if (typeof data.quota?.remainingToday === "number") {
        setQuotaNote(`درخواست‌های باقی‌ماندهٔ امروز: ${data.quota.remainingToday}`);
      }
      return data.response;
    } catch {
      setError("اتصال به Nova AI برقرار نشد. اتصال اینترنت را بررسی کن و دوباره تلاش کن.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  function baseContext(extra?: Record<string, unknown>) {
    return {
      ...(courseSlug && lessonSlug ? { courseSlug, lessonSlug } : {}),
      ...(extra ?? {}),
    };
  }

  async function submit() {
    setResponse(null);
    setQuizExplanation(null);
    const intent = mode.intent;
    let message = input.trim();
    const context: Record<string, unknown> = baseContext();

    if (intent === "tutor.hint") {
      message = `گام ${hintStep}`;
      setHintStep((s) => Math.min(s + 1, 6));
    } else if (intent === "quiz.generate") {
      message = "تمرین بساز";
    } else if (intent === "code.analyzeError") {
      if (!message && !codeInput.trim()) {
        setError("متن خطا یا کد را وارد کن تا تحلیل کنم.");
        return;
      }
      context.errorMessage = message;
      if (codeInput.trim()) context.code = codeInput;
    } else if (CODE_ONLY_INTENTS.has(intent)) {
      if (!codeInput.trim()) {
        setError("کدت را وارد کن تا بررسی کنم.");
        return;
      }
      message = codeInput;
      context.code = codeInput;
    } else if (mode.needsInput && !message) {
      setError("ابتدا متن را بنویس، بعد ارسال کن.");
      return;
    }
    if (!message) message = "نمایش بده";

    const out = await callNova({ intent, message, context });
    if (!out) return;
    setResponse(out);
    if (intent === "quiz.generate") {
      const q = out.structured as QuizQuestionView | undefined;
      if (q && Array.isArray(q.options)) {
        setQuiz(q);
        setQuizPicked(null);
      } else {
        setQuiz(null);
      }
    } else {
      setQuiz(null);
    }
  }

  async function pickQuizOption(optionId: string) {
    if (!quiz || quizPicked) return;
    setQuizPicked(optionId);
    const out = await callNova({
      intent: "quiz.explain",
      message: "توضیح پاسخ",
      context: baseContext({ quizQuestion: quiz, selectedOptionId: optionId }),
    });
    if (out) {
      setQuizExplanation(out.text);
      setResponse(out);
    }
  }

  const modelLabel =
    response?.model === "codenova-internal" ? "موتور داخلی قاعده‌محور CodeNova" : response?.model ?? null;
  const isInternal = response?.engineKind === "internal" || response?.model === "codenova-internal";
  const confidencePercent =
    typeof response?.confidence === "number" ? Math.round(response.confidence * 100) : null;
  const findings = Array.isArray(response?.structured)
    ? (response.structured as CodeFindingView[])
    : null;

  return (
    <Card className="liquid-card mt-8 border-primary/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden />
          Nova AI — دستیار آموزشی
        </CardTitle>
        {modelLabel ? <Badge variant="neutral">{modelLabel}</Badge> : null}
      </div>
      <p className="mt-2 text-xs leading-6 text-muted-foreground">
        Nova AI داخل کدنوا کار می‌کند:{" "}
        {standalone
          ? "پاسخ‌ها از محتوای واقعی کدنوا (درس‌ها، تمرین‌ها، مفاهیم و مقاله‌ها) بازیابی می‌شوند و پیشنهاد مسیر بر اساس پیشرفت واقعی توست."
          : "پاسخ‌های درسی بر اساس محتوای واقعی درس، پیشنهاد مسیر بر اساس پیشرفت واقعی تو."}{" "}
        خروجی راهنماست، نه جایگزین مطالعه.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="حالت‌های Nova AI">
        {MODES.map((m) => (
          <Button
            key={m.intent}
            type="button"
            size="sm"
            variant={m.intent === mode.intent ? "primary" : "outline"}
            aria-pressed={m.intent === mode.intent}
            onClick={() => {
              setMode(m);
              setError(null);
              setResponse(null);
              setQuiz(null);
              setQuizExplanation(null);
            }}
          >
            {m.label}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{mode.hint}</p>
      {initialQuery?.trim() ? (
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground" role="status">
          عبارت جست‌وجویت با تو آمده است؛ ویرایشش کن یا «ارسال به Nova» را بزن.
        </p>
      ) : null}

      {CODE_ONLY_INTENTS.has(mode.intent) ? (
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">{mode.inputLabel}</span>
          <textarea
            dir="ltr"
            className="field w-full font-mono text-left"
            rows={6}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder={mode.placeholder}
            aria-label={mode.inputLabel}
          />
        </label>
      ) : mode.codeInput ? (
        <>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium">{mode.inputLabel}</span>
            <textarea
              dir="ltr"
              className="field w-full text-left"
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode.placeholder}
              aria-label={mode.inputLabel}
            />
          </label>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-medium">کد پیرامون خطا (اختیاری)</span>
            <textarea
              dir="ltr"
              className="field w-full font-mono text-left"
              rows={5}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="function …"
              aria-label="کد پیرامون خطا"
            />
          </label>
        </>
      ) : mode.needsInput ? (
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium">{mode.inputLabel}</span>
          <textarea
            className="field w-full"
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={mode.placeholder}
            aria-label={mode.inputLabel}
          />
        </label>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={submit} disabled={loading || (mode.needsInput && !NO_INPUT_INTENTS.has(mode.intent) && mode.intent === "tutor.answer" && !input.trim())}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
          {mode.intent === "tutor.hint" ? "راهنمایی بعدی" : "ارسال به Nova"}
        </Button>
        {quotaNote ? <span className="text-xs text-muted-foreground">{quotaNote}</span> : null}
      </div>

      {needsLogin ? (
        <Alert variant="warning" className="mt-4">
          برای استفاده از Nova AI باید وارد حساب کاربری شوی.{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            ورود به حساب
          </Link>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      ) : null}

      {quiz ? (
        <div className="mt-5 rounded-[1.35rem] border border-border bg-surface-elevated p-4">
          <p className="text-sm font-semibold leading-7">{quiz.question}</p>
          <div className="mt-3 space-y-2">
            {quiz.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={loading || quizPicked !== null}
                onClick={() => pickQuizOption(opt.id)}
                aria-pressed={quizPicked === opt.id}
                className="flex w-full items-start gap-2 rounded-[1.1rem] border border-border bg-surface px-3 py-2 text-right text-sm leading-7 transition hover:border-primary/50 disabled:cursor-default disabled:opacity-80"
              >
                <Badge variant={quizPicked === opt.id ? "primary" : "neutral"}>{opt.id}</Badge>
                <span>{opt.text}</span>
                {quizPicked === opt.id ? <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden /> : null}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">یک گزینه را انتخاب کن تا توضیح پاسخ را ببینی. این سؤال تمرینی است و در نمرهٔ آزمون درس حساب نمی‌شود.</p>
        </div>
      ) : null}

      {quizExplanation ? (
        <div className="mt-4 whitespace-pre-wrap rounded-[1.35rem] border border-success/30 bg-success/5 p-4 text-sm leading-7" role="status">
          {quizExplanation}
        </div>
      ) : response && mode.intent !== "quiz.generate" ? (
        <div className="mt-5 space-y-3">
          <div className="whitespace-pre-wrap rounded-[1.35rem] border border-border bg-surface-elevated p-4 text-sm leading-7" role="status">
            {response.text}
          </div>
          {findings && findings.length > 0 ? (
            <ul className="space-y-2">
              {findings.map((f, i) => (
                <li key={i} className="flex items-start gap-2 rounded-[1.1rem] border border-border px-3 py-2 text-sm leading-6">
                  {f.severity === "critical" ? (
                    <XCircle className="mt-1 h-4 w-4 shrink-0 text-error" aria-hidden />
                  ) : (
                    <Bot className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  )}
                  <span>
                    <Badge variant={f.severity === "critical" ? "error" : f.severity === "warning" ? "warning" : "neutral"}>
                      {f.severity === "critical" ? "بحرانی" : f.severity === "warning" ? "هشدار" : "اطلاع"}
                    </Badge>{" "}
                    {f.message}
                    {f.suggestion ? <span className="block text-xs text-muted-foreground">{f.suggestion}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {response.sources && response.sources.length > 0 ? (
            <div className="rounded-[1.35rem] border border-border bg-surface-elevated p-4">
              <p className="text-xs font-bold text-foreground">
                منابع این پاسخ در کدنوا
                {confidencePercent !== null ? (
                  <span className="ms-2 font-normal text-muted-foreground">اطمینان بازیابی: {confidencePercent.toLocaleString("fa-IR")}٪</span>
                ) : null}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-6">
                {response.sources.map((s, i) => (
                  <li key={`${s.kind}-${s.title}-${i}`} className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">{s.kind === "lesson" ? "درس" : s.kind === "article" ? "مقاله" : s.kind === "exercise" ? "تمرین" : s.kind === "concept" ? "مفهوم" : s.kind === "course" ? "دوره" : "منبع"}</Badge>
                    {s.href ? (
                      <Link href={s.href} className="font-semibold text-primary hover:underline">
                        {s.title}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground/85">{s.title}</span>
                    )}
                    <span className="text-muted-foreground">ارتباط: {Math.round(s.score * 100).toLocaleString("fa-IR")}٪</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {isInternal ? (
            <p className="text-[11px] leading-5 text-muted-foreground">
              این پاسخ را موتور داخلی قاعده‌محور CodeNova ساخته است (مدل زبانی خارجی نیست) و فقط از محتوای خود کدنوا تغذیه می‌شود.
            </p>
          ) : null}
          {response.suggestions && response.suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {response.suggestions.map((s) => (
                <Button
                  key={`${s.intent}-${s.label}`}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loading}
                  onClick={() => {
                    const next = MODES.find((m) => m.intent === s.intent);
                    if (next) {
                      setMode(next);
                      if (s.message) setInput(s.message);
                    }
                  }}
                >
                  {s.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
