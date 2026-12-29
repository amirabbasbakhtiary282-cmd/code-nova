"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, CircleHelp, ClipboardList, RotateCcw, Trophy, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { submitQuiz } from "@/features/quiz/actions";
import { useQuizAttempts, useRecordQuizAttempt } from "@/features/progress/hooks";
import { QUIZ_PASS_PERCENT } from "@/features/quiz/grading";
import { answersFingerprint, resolveClientKey, type ClientKeyState } from "@/features/quiz/client-key";
import type { PublicQuizQuestion, QuizGradingResult, QuizType } from "@/types";

interface QuizPanelProps {
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string;
  questions: PublicQuizQuestion[];
}

function makeClientKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function QuizPanel({ quizType, courseSlug, lessonSlug, questions }: QuizPanelProps) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<QuizGradingResult | null>(null);
  const [error, setError] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const recordAttempt = useRecordQuizAttempt();
  // One idempotency key per answer set: a retry after a lost response must
  // replay with the same key instead of storing a duplicate attempt.
  const clientKeyRef = useRef<ClientKeyState | null>(null);
  const attempts = useQuizAttempts(courseSlug, lessonSlug, quizType);
  const lastAttempt = attempts[0] ?? null;

  const title = quizType === "course" ? "آزمون پایان دوره" : "آزمون این درس";
  const answeredCount = useMemo(
    () => questions.filter((question) => (answers[question.id]?.length ?? 0) > 0).length,
    [answers, questions],
  );

  const toggleOption = (question: PublicQuizQuestion, optionId: string) => {
    setAnswers((prev) => {
      const current = prev[question.id] ?? [];
      if (question.type === "single") {
        return { ...prev, [question.id]: [optionId] };
      }
      const exists = current.includes(optionId);
      return { ...prev, [question.id]: exists ? current.filter((id) => id !== optionId) : [...current, optionId] };
    });
    if (result) setResult(null); // any change invalidates a previous result view
    setError("");
  };

  const handleSubmit = () => {
    if (answeredCount < questions.length) {
      setError("برای ثبت، به همه سؤال‌ها پاسخ بده.");
      return;
    }

    const keyState = resolveClientKey(clientKeyRef.current, answersFingerprint(answers), makeClientKey);
    clientKeyRef.current = keyState;

    const payload = {
      quizType,
      courseSlug,
      lessonSlug: lessonSlug ?? null,
      clientKey: keyState.key,
      answers: questions.map((question) => ({
        questionId: question.id,
        selectedOptionIds: answers[question.id] ?? [],
      })),
    };

    startTransition(async () => {
      const response = await submitQuiz(payload);
      if (!response.ok) {
        setError(response.error);
        return;
      }

      const createdAt = response.attempt?.createdAt ?? new Date().toISOString();
      recordAttempt({
        ...(payload.clientKey ? { clientKey: payload.clientKey } : {}),
        quizType,
        courseSlug,
        ...(lessonSlug ? { lessonSlug } : {}),
        score: response.result.score,
        total: response.result.total,
        percent: response.result.percent,
        passed: response.result.passed,
        answers: response.result.answers,
        createdAt,
      });

      setResult(response.result);
      setError("");
    });
  };

  const handleRetry = () => {
    setAnswers({});
    setResult(null);
    setError("");
  };

  if (questions.length === 0) {
    return null;
  }

  return (
    <Card className="mt-8 border-primary/25">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-primary" aria-hidden />
          {title}
          <Badge variant="neutral">{questions.length} سؤال</Badge>
        </CardTitle>
        {lastAttempt ? (
          <Badge variant={lastAttempt.passed ? "success" : "warning"}>
            آخرین تلاش: {lastAttempt.percent}%
          </Badge>
        ) : null}
      </div>
      <CardBody className="mt-1 text-xs text-muted-foreground">
        نمره قبولی {QUIZ_PASS_PERCENT}٪ است. می‌توانی هر چند بار که خواستی تکرار کنی؛ بهترین نمره‌ها برایت ثبت می‌شوند.
      </CardBody>

      {result ? (
        <QuizResultView result={result} attempts={attempts} questions={questions} onRetry={handleRetry} />
      ) : (
        <>
          <div className="mt-4 space-y-4">
            {questions.map((question, index) => {
              const selected = answers[question.id] ?? [];
              return (
                <fieldset
                  key={question.id}
                  aria-labelledby={`quiz-prompt-${question.id}`}
                  className="rounded-[1.1rem] border border-border bg-surface-elevated/45 p-4"
                >
                  <legend className="sr-only">سؤال {index + 1}</legend>
                  <p id={`quiz-prompt-${question.id}`} className="text-sm font-semibold text-foreground">
                    <span className="ml-2 text-xs text-muted-foreground">{index + 1}.</span>
                    {question.prompt}
                    {question.type === "multiple" ? (
                      <span className="mr-2 text-[10px] text-muted-foreground">(چند گزینه‌ای)</span>
                    ) : null}
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option) => {
                      const active = selected.includes(option.id);
                      // Native radio/checkbox inputs (visually hidden but
                      // focusable) give correct keyboard behaviour — arrow
                      // keys within a radio group, Space toggling — and
                      // correct screen-reader semantics for free, which
                      // role="radio"/"checkbox" buttons did not.
                      return (
                        <label
                          key={option.id}
                          className={`cursor-pointer rounded-[1.1rem] border px-3 py-2 text-right text-xs leading-relaxed transition-colors ${
                            active
                              ? "border-primary/60 bg-primary/15 text-primary"
                              : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          } ${isPending ? "pointer-events-none opacity-60" : ""}`}
                        >
                          <input
                            type={question.type === "multiple" ? "checkbox" : "radio"}
                            name={`quiz-${quizType}-${courseSlug}-${lessonSlug ?? "course"}-${question.id}`}
                            value={option.id}
                            checked={active}
                            disabled={isPending}
                            onChange={() => toggleOption(question, option.id)}
                            className="peer sr-only"
                          />
                          <span className="peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                            {option.text}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>

          {error ? (
            <p role="alert" className="mt-3 rounded-[1.1rem] border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Progress value={Math.round((answeredCount / questions.length) * 100)} className="w-24" />
              {answeredCount} از {questions.length} پاسخ‌داده شد
            </div>
            <Button onClick={handleSubmit} disabled={isPending}>
              {isPending ? "در حال ثبت…" : "ثبت پاسخ‌ها"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function QuizResultView({
  result,
  attempts,
  questions,
  onRetry,
}: {
  result: QuizGradingResult;
  attempts: ReturnType<typeof useQuizAttempts>;
  questions: PublicQuizQuestion[];
  onRetry: () => void;
}) {
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const passed = result.passed;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-[1.35rem] border p-4 ${
          passed ? "border-success/30 bg-success/10" : "border-warning/30 bg-warning/10"
        }`}
      >
        <div className="flex items-center gap-3">
          {passed ? (
            <Trophy className="h-8 w-8 text-success" aria-hidden />
          ) : (
            <CircleHelp className="h-8 w-8 text-warning" aria-hidden />
          )}
          <div>
            <p className="text-lg font-bold">{passed ? "قبول شدی 🎉" : "هنوز نه؛ دوباره تلاش کن"}</p>
            <p className="text-xs text-muted-foreground">
              {result.score} از {result.total} امتیاز · {result.percent}٪
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={onRetry} className="gap-1">
          <RotateCcw className="h-4 w-4" aria-hidden />
          تلاش دوباره
        </Button>
      </div>

      <div className="mt-3">
        <p className="text-xs text-muted-foreground">روند نمره‌های تو در این آزمون</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {attempts.slice(0, 6).map((attempt, index) => (
            <Badge key={`${attempt.createdAt}-${index}`} variant={attempt.passed ? "success" : "neutral"}>
              {attempt.percent}٪{attempt.passed ? " ✓" : ""}
            </Badge>
          ))}
        </div>
      </div>

      {result.weakTopics.length > 0 ? (
        <div className="mt-4">
          <p className="text-xs font-semibold text-muted-foreground">مباحثی که باید مرور کنی:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {result.weakTopics.map((topic) => (
              <Badge key={topic} variant="warning">{topic}</Badge>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">مرور سؤال‌ها</p>
        {result.answers.map((answer, index) => (
          <div
            key={answer.questionId}
            className={`rounded-[1.1rem] border p-3 text-xs leading-relaxed ${
              answer.correct ? "border-success/25 bg-success/5" : "border-error/25 bg-error/5"
            }`}
          >
            <p className="flex items-start gap-2 font-semibold text-foreground">
              {answer.correct ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden />
              )}
              <span>
                <span className="ml-1 text-muted-foreground">{index + 1}.</span>
                {questionById.get(answer.questionId)?.prompt ?? ""}
              </span>
            </p>
            {answer.correct ? null : (
              <p className="mt-2 pr-6 text-muted-foreground">
                پاسخ درست:{" "}
                <span className="text-success">
                  {questionById
                    .get(answer.questionId)
                    ?.options.filter((option) => answer.correctOptionIds.includes(option.id))
                    .map((option) => option.text)
                    .join("، ")}
                </span>
              </p>
            )}
            {answer.explanation ? <p className="mt-1 pr-6 text-muted-foreground">{answer.explanation}</p> : null}
          </div>
        ))}
      </div>
    </motion.div>
  );
}
