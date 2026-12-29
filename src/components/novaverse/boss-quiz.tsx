"use client";

import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Send, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { postNovaVerse } from "./api";
import type { PublicQuizQuestion } from "@/types";

interface BossStepResponse {
  passed: boolean;
  awardedXp: number;
  awardedCoins: number;
  bossDefeated: boolean;
  percent: number;
  message: string;
  feedback: Array<{ title: string; detail: string }>;
}

/**
 * Server-graded boss quiz step. The answer key never reaches the browser: we
 * only send option ids and render whatever verdict the server returns.
 */
export function BossQuiz({
  bossKey,
  stepKey,
  question,
}: {
  bossKey: string;
  stepKey: string;
  question: PublicQuizQuestion;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BossStepResponse | null>(null);

  const toggle = (id: string) => {
    if (result?.passed) return;
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  if (result?.passed) {
    return (
      <div className="mt-2 rounded-2xl border border-success/30 bg-success/10 px-3 py-2 text-[11px]" role="status">
        <p className="flex items-center gap-1 font-bold text-success">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {result.message}
        </p>
        <p className="mt-0.5 text-muted-foreground" dir="ltr">
          +{result.awardedXp} XP · boss {result.percent}%
        </p>
        {result.bossDefeated ? <p className="mt-1 font-semibold text-warning">این باس شکست خورد! نشانش در پروفایلت ثبت شد.</p> : null}
      </div>
    );
  }

  return (
    <div className="mt-2">
      <p className="text-[11px] leading-5 text-foreground">{question.prompt}</p>
      <ul className="mt-2 space-y-1.5">
        {question.options.map((option) => {
          const active = selected.includes(option.id);
          return (
            <li key={option.id}>
              <label
                className={`flex cursor-pointer items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] transition-colors ${
                  active ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-surface/50 text-muted-foreground hover:border-primary/30"
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggle(option.id)}
                  className="mt-0.5 h-3.5 w-3.5 accent-[hsl(var(--primary))]"
                  disabled={pending}
                />
                <span>{option.text}</span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={selected.length === 0 || pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            const response = await postNovaVerse<BossStepResponse & Record<string, unknown>>("/api/novaverse/bosses/submit", {
              bossKey,
              stepKey,
              selectedOptionIds: selected,
            });
            setPending(false);
            if (!response.ok) {
              setError(response.message);
              return;
            }
            setResult(response.data);
            if (response.data.passed) router.refresh();
          }}
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}
          ارسال پاسخ
        </Button>
        {error ? (
          <span className="inline-flex items-center gap-1 text-[10px] text-error" role="alert">
            <XCircle className="h-3 w-3" aria-hidden /> {error}
          </span>
        ) : null}
        {result && !result.passed ? (
          <span className="text-[10px] text-error" role="status">پاسخ درست نبود؛ دوباره فکر کن.</span>
        ) : null}
      </div>

      {result && !result.passed && result.feedback.length > 0 ? (
        <ul className="mt-2 space-y-1 text-[10px] leading-4 text-muted-foreground">
          {result.feedback.map((item) => (
            <li key={item.title}>• {item.detail}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
