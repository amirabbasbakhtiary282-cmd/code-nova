// Nova Coach panel — deterministic advice with visible evidence.
import Link from "next/link";
import { Brain, ChevronLeft, Compass } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { CoachDifficulty, CoachPlan } from "@/server/services/novaverse/coach";

const DIFFICULTY_LABELS: Record<CoachDifficulty, string> = {
  supportive: "پشتیبان (مرور و تمرین کوتاه)",
  balanced: "متعادل (تمرین + پیشروی)",
  challenging: "چالشی (باس و تمرین سخت)",
};

export function CoachCard({ plan }: { plan: CoachPlan }) {
  return (
    <section className="surface-card p-5" aria-labelledby="nv-coach-heading">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1.5">
            <Brain className="h-3.5 w-3.5" aria-hidden /> مربی نوا
          </p>
          <h2 id="nv-coach-heading" className="text-sm font-extrabold text-foreground">
            {plan.headline}
          </h2>
        </div>
        <Badge variant="info">{DIFFICULTY_LABELS[plan.difficulty]}</Badge>
      </div>

      <p className="text-[11px] leading-5 text-muted-foreground">{plan.diagnosis}</p>

      {plan.focusSkill ? (
        <p className="mt-2 rounded-2xl border border-border bg-surface/60 px-3 py-2 text-[11px] leading-5 text-foreground">
          <span className="font-bold text-primary">تمرکز پیشنهادی: </span>
          {plan.focusSkill.title} — {plan.focusSkill.reason}
        </p>
      ) : null}

      <ol className="mt-3 space-y-2">
        {plan.steps.map((step) => (
          <li key={`${step.kind}|${step.title}`}>
            <Link
              href={step.href}
              className="group flex items-start gap-2 rounded-2xl border border-transparent px-2 py-2 transition-colors hover:border-border hover:bg-surface-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-foreground">{step.title}</span>
                <span className="block text-[10px] leading-4 text-muted-foreground">{step.reason}</span>
              </span>
              <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100">
                {step.cta} <ChevronLeft className="h-3 w-3" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
        این پیشنهادها قاعده‌محور و روی سرور ساخته می‌شوند؛ دلیل هر کدام کنارش نوشته شده تا خودت قضاوت کنی.
      </p>
    </section>
  );
}
