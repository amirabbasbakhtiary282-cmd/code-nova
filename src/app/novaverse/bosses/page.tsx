import Link from "next/link";
import { Code2, Lock, ShieldCheck, Swords, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ButtonLink } from "@/components/ui/button-link";
import { BossQuiz } from "@/components/novaverse/boss-quiz";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { loadBossBoard } from "@/server/services/novaverse/bosses";
import { getSkill } from "@/features/novaverse/skills";
import { getShopItem } from "@/features/novaverse/catalog";

export const dynamic = "force-dynamic";

export default async function NovaVerseBossesPage() {
  const { repos, userId, context, displayName } = await loadPlayerPage();
  const board = await loadBossBoard(repos, userId, context.season.id);

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="surface-card mb-5 p-5">
        <p className="eyebrow mb-1 flex items-center gap-1.5">
          <Swords className="h-3.5 w-3.5" aria-hidden /> نبردها
        </p>
        <h2 className="text-base font-extrabold text-foreground">
          {board.defeatedCount} باس از {board.totalCount} شکست خورده
        </h2>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          هر باس چند مرحله دارد: کدِ واقعی در آزمایشگاه (با ارزیابی سرور) و پرسش‌های آزمون پایان دوره. مرحله‌ها
          فقط یک‌بار ثبت می‌شوند و پاسخ درست در مرورگر نیست.
        </p>
        <div className="mt-3">
          <Progress value={Math.round((board.defeatedCount / Math.max(1, board.totalCount)) * 100)} label="پیشرفت نبردها" />
        </div>
      </section>

      <div className="space-y-4">
        {board.bosses.map((boss) => {
          const reward = boss.rewardItemKey ? getShopItem(boss.rewardItemKey) : null;
          const regionSkill = getSkill(boss.key.split("-")[0]);
          return (
            <section key={boss.key} id={boss.key} className="surface-card scroll-mt-24 p-5" aria-labelledby={`boss-${boss.key}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 id={`boss-${boss.key}`} className="text-sm font-extrabold text-foreground">
                    <span aria-hidden>{boss.glyph} </span>
                    {boss.title}
                  </h3>
                  <p className="text-[10px] text-muted-foreground">{boss.tagline}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {boss.defeated ? (
                      <Badge variant="success"><Trophy className="h-3 w-3" aria-hidden /> شکست خورده</Badge>
                    ) : boss.regionUnlocked ? (
                      <Badge variant="primary">آمادهٔ نبرد</Badge>
                    ) : (
                      <Badge variant="neutral"><Lock className="h-3 w-3" aria-hidden /> منطقه قفل است</Badge>
                    )}
                    <Badge variant="neutral">سطح لازم: <span dir="ltr">{boss.requiredLevel}</span></Badge>
                    {regionSkill ? <Badge variant="neutral">{regionSkill.title}</Badge> : null}
                    {reward ? <span className={`rounded-full border border-border px-2 py-0.5 text-[10px] ${reward.style}`}>{reward.title}</span> : null}
                  </div>
                </div>
                <div className="w-full max-w-56">
                  <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                    <span>پیشرفت مراحل</span>
                    <span dir="ltr">{boss.completedStepKeys.length}/{boss.steps.length}</span>
                  </div>
                  <Progress value={boss.percent} label={`پیشرفت ${boss.title}`} />
                </div>
              </div>

              <ol className="mt-4 space-y-2">
                {boss.steps.map((step, index) => {
                  const done = boss.completedStepKeys.includes(step.key);
                  const isCurrent = boss.currentStep?.key === step.key;
                  return (
                    <li key={step.key} className={`rounded-2xl border p-3 ${done ? "border-success/25 bg-success/5" : isCurrent ? "border-primary/40 bg-primary/5" : "border-border bg-surface/40"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface text-[10px]" dir="ltr">
                            {index + 1}
                          </span>
                          {step.kind === "code" ? <Code2 className="h-3.5 w-3.5 text-info" aria-hidden /> : <ShieldCheck className="h-3.5 w-3.5 text-secondary-accent" aria-hidden />}
                          {step.title}
                        </p>
                        {done ? (
                          <Badge variant="success">ثبت شد</Badge>
                        ) : isCurrent && boss.regionUnlocked && boss.levelMet ? (
                          step.kind === "code" ? (
                            <ButtonLink
                              href={`/lab?exercise=${encodeURIComponent(step.exerciseSlug)}&novaverse=boss&boss=${encodeURIComponent(boss.key)}&step=${encodeURIComponent(step.key)}`}
                              size="sm"
                            >
                              حل در آزمایشگاه
                            </ButtonLink>
                          ) : (
                            <Badge variant="primary">آزمون سرور</Badge>
                          )
                        ) : (
                          <Badge variant="neutral">در انتظار</Badge>
                        )}
                      </div>

                      {isCurrent && boss.regionUnlocked && boss.levelMet && step.kind === "quiz" && boss.currentQuizQuestion ? (
                        <BossQuiz bossKey={boss.key} stepKey={step.key} question={boss.currentQuizQuestion} />
                      ) : null}

                      {isCurrent && !boss.regionUnlocked ? (
                        <p className="mt-1.5 text-[10px] text-muted-foreground">
                          اول دروازه‌های منطقه را باز کن؛ در نقشهٔ جهان می‌بینی چه چیزی کم است.
                        </p>
                      ) : null}
                      {isCurrent && boss.regionUnlocked && !boss.levelMet ? (
                        <p className="mt-1.5 text-[10px] text-muted-foreground">
                          این باس به سطح {boss.requiredLevel} نیاز دارد؛ تو سطح {board.level} هستی.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
