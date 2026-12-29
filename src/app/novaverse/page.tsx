import Link from "next/link";
import { CalendarCheck2, ChevronLeft, Coins, Flame, Map, Sparkles, Swords, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ButtonLink } from "@/components/ui/button-link";
import { ClaimButton } from "@/components/novaverse/claim-button";
import { CoachCard } from "@/components/novaverse/coach-card";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { QuestList } from "@/components/novaverse/quest-list";
import { loadCoachPlan } from "@/server/services/novaverse/coach-service";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { getShopItem } from "@/features/novaverse/catalog";
import { SEASON_XP_GOAL } from "@/features/novaverse/config";

export const dynamic = "force-dynamic";

export default async function NovaVerseHomePage() {
  const { repos, userId, displayName, context, board } = await loadPlayerPage();
  const coach = await loadCoachPlan(repos, userId, context, board);
  const nextBoss = context.bosses.find((boss) => !boss.defeated) ?? null;
  const unlockedAchievements = context.achievements.views.filter((view) => view.unlocked).slice(-3).reverse();
  const daily = context.dailyChallenge;
  const seasonReward = getShopItem(context.season.rewardItemKey);
  const seasonProgress = Math.round((context.seasonXp / SEASON_XP_GOAL) * 100);
  const focusRegion = context.focusRegion;

  return (
    <div className="space-y-6">
      <PlayerHeader context={context} displayName={displayName} />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Daily challenge */}
        <section className="surface-card flex flex-col justify-between p-5" aria-labelledby="nv-daily-heading">
          <div>
            <p className="eyebrow mb-1 flex items-center gap-1.5">
              <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden /> چالش امروز
            </p>
            <h2 id="nv-daily-heading" className="text-sm font-extrabold text-foreground">
              {daily.title}
            </h2>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              یک تمرین واقعی با ارزیابی سرور. فقط تمرینِ بررسی‌شده امروز به مأموریت‌های تو اضافه می‌شود.
            </p>
            <div className="mt-2 flex items-center gap-2 text-[10px] text-muted-foreground">
              <Badge variant="primary"><Sparkles className="h-3 w-3" aria-hidden /> <span dir="ltr">{daily.xp}</span> XP</Badge>
              <Badge variant="warning"><Coins className="h-3 w-3" aria-hidden /> <span dir="ltr">{daily.coins}</span></Badge>
              {daily.completed ? <Badge variant="success">کامل شد</Badge> : <Badge variant="neutral">{daily.difficulty}</Badge>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {daily.claimed ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                <Trophy className="h-3.5 w-3.5" aria-hidden /> پاداش چالش ثبت شد
              </span>
            ) : daily.completed ? (
              <ClaimButton endpoint="/api/novaverse/daily-challenge/claim" label="دریافت پاداش چالش" successLabel="ثبت شد" />
            ) : (
              <ButtonLink href={daily.href} size="sm">
                رفتن به چالش <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              </ButtonLink>
            )}
          </div>
        </section>

        {/* League */}
        <section className="surface-card p-5" aria-labelledby="nv-league-heading">
          <p className="eyebrow mb-1 flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5" aria-hidden /> لیگ هفتگی
          </p>
          <h2 id="nv-league-heading" className="text-sm font-extrabold text-foreground">
            {context.league.tier.title}
          </h2>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            {context.league.selfRank
              ? `رتبهٔ تو در این هفته: ${context.league.selfRank} از ${context.league.cohortSize} نفر`
              : "این هفته هنوز امتیازی در لیگ ثبت نشده."}
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <p className="text-[10px] text-muted-foreground">امتیاز هفته</p>
              <p className="text-2xl font-extrabold tabular-nums text-foreground" dir="ltr">
                {context.weekXp}
              </p>
            </div>
            <Flame className="h-7 w-7 text-warning/70" aria-hidden />
          </div>
          <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
            گروه‌بندی بر اساس سطح و فعالیت چهار هفتهٔ اخیر است؛ نام‌ها پیش‌فرض پنهان‌اند.
          </p>
          <Link href="/novaverse/leagues" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
            جدول لیگ و دوستان <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>

        {/* Next boss */}
        <section className="surface-card p-5" aria-labelledby="nv-boss-heading">
          <p className="eyebrow mb-1 flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5" aria-hidden /> نبرد بعدی
          </p>
          <h2 id="nv-boss-heading" className="text-sm font-extrabold text-foreground">
            {nextBoss ? nextBoss.title : "همهٔ باس‌ها شکست خورده‌اند"}
          </h2>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            {nextBoss
              ? nextBoss.currentStep?.title ?? "مرحلهٔ بعدی این باس را ادامه بده."
              : "نبرد تازه‌ای به‌زودی باز می‌شود؛ تا آن موقع مأموریت‌های فصل را کامل کن."}
          </p>
          {nextBoss ? (
            <>
              <div className="mt-3">
                <Progress value={nextBoss.percent} label={`پیشرفت ${nextBoss.title}`} />
              </div>
              <p className="mt-1.5 text-[10px] text-muted-foreground" dir="ltr">
                {nextBoss.completedStepKeys.length}/{nextBoss.steps.length} steps
              </p>
              <Link href="/novaverse/bosses" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                ورود به نبرد <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </>
          ) : null}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="surface-card p-5" aria-labelledby="nv-quests-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="nv-quests-heading" className="text-sm font-extrabold text-foreground">مأموریت‌های امروز</h2>
            <Link href="/novaverse/quests" className="text-[11px] font-semibold text-primary hover:underline">
              همهٔ مأموریت‌ها ←
            </Link>
          </div>
          <QuestList quests={board.daily} emptyMessage="برای امروز مأموریتی ساخته نشده؛ یک درس یا تمرین کامل کن." />
        </section>

        <div className="space-y-4">
          <CoachCard plan={coach} />

          <section className="surface-card p-5" aria-labelledby="nv-world-heading">
            <h2 id="nv-world-heading" className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Map className="h-4 w-4 text-primary" aria-hidden /> منطقهٔ در دسترس
            </h2>
            {focusRegion ? (
              <>
                <p className="text-xs font-bold text-foreground">
                  {focusRegion.glyph} {focusRegion.title}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{focusRegion.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {focusRegion.gates.map((gate) => (
                    <Badge key={gate.kind} variant={gate.met ? "success" : "neutral"}>
                      {gate.label} {gate.met ? "✓" : `${gate.current}/${gate.target}`}
                    </Badge>
                  ))}
                </div>
                <Link href="/novaverse/world" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                  دیدن نقشهٔ جهان <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground">منطقه‌ای باز نشده؛ با تکمیل اولین درس شروع می‌شود.</p>
            )}
          </section>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="surface-card p-5" aria-labelledby="nv-achievements-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="nv-achievements-heading" className="text-sm font-extrabold text-foreground">دستاوردها</h2>
            <span className="text-[11px] text-muted-foreground" dir="ltr">
              {context.achievements.unlockedCount}/{context.achievements.total}
            </span>
          </div>
          {unlockedAchievements.length === 0 ? (
            <p className="text-[11px] leading-5 text-muted-foreground">
              هنوز دستاوردی باز نشده؛ اولین درس را کامل کن.
            </p>
          ) : (
            <ul className="space-y-2">
              {unlockedAchievements.map((achievement) => (
                <li key={achievement.key} className={`rounded-2xl border bg-surface/60 px-3 py-2 nv-rarity-${achievement.rarity}`}>
                  <p className="text-xs font-bold text-foreground">{achievement.title}</p>
                  <p className="text-[10px] text-muted-foreground">{achievement.description}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/novaverse/achievements" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
            همهٔ دستاوردها <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>

        <section className="surface-card p-5" aria-labelledby="nv-season-heading">
          <h2 id="nv-season-heading" className="text-sm font-extrabold text-foreground">{context.season.title}</h2>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{context.season.tagline}</p>
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
              <span>پیشرفت فصل</span>
              <span dir="ltr">{context.seasonXp} / {SEASON_XP_GOAL}</span>
            </div>
            <Progress value={seasonProgress} label="پیشرفت فصل" />
          </div>
          {seasonReward ? (
            <p className="mt-2 text-[10px] text-muted-foreground">
              پاداش فصل: <span className={seasonReward.style}>{seasonReward.title}</span>
            </p>
          ) : null}
          <Link href="/novaverse/seasons" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
            مأموریت‌های فصل <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>

        <section className="surface-card p-5" aria-labelledby="nv-quick-heading">
          <h2 id="nv-quick-heading" className="mb-2 text-sm font-extrabold text-foreground">قدم‌های سریع</h2>
          <div className="flex flex-col gap-2">
            <Link href="/exercises" className="rounded-2xl border border-border bg-surface/60 px-3 py-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary">
              یک تمرین تازه شروع کن
            </Link>
            <Link href="/novaverse/skills" className="rounded-2xl border border-border bg-surface/60 px-3 py-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary">
              دیدن شاخه‌های مهارتی
            </Link>
            <Link href={context.dailyChallenge.href} className="rounded-2xl border border-border bg-surface/60 px-3 py-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary">
              تمرین چالش امروز
            </Link>
          </div>
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
            همهٔ امتیازها از فعالیت بررسی‌شده ساخته می‌شوند؛ محدودیت روزانه{" "}
            <span dir="ltr">{context.dailyCap}</span> XP است.
          </p>
        </section>
      </div>
    </div>
  );
}
