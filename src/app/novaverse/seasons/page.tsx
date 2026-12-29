import { CalendarRange, Gift, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { QuestList } from "@/components/novaverse/quest-list";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { SEASON_XP_GOAL } from "@/features/novaverse/config";
import { getShopItem } from "@/features/novaverse/catalog";
import { getSkill } from "@/features/novaverse/skills";

export const dynamic = "force-dynamic";

export default async function NovaVerseSeasonsPage() {
  const { context, board, displayName } = await loadPlayerPage();
  const season = context.season;
  const reward = getShopItem(season.rewardItemKey);
  const focus = getSkill(season.focusSkill);
  const percent = Math.min(100, Math.round((context.seasonXp / SEASON_XP_GOAL) * 100));

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="gradient-card mb-5 p-5 sm:p-6" aria-labelledby="nv-season-heading">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow mb-1 flex items-center gap-1.5">
              <CalendarRange className="h-3.5 w-3.5" aria-hidden /> فصل جاری · <span dir="ltr">{season.id}</span>
            </p>
            <h2 id="nv-season-heading" className="text-lg font-extrabold text-foreground">{season.title}</h2>
            <p className="mt-1 max-w-xl text-[11px] leading-5 text-muted-foreground">{season.tagline}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="primary">
                <Sparkles className="h-3 w-3" aria-hidden /> مهارت کانونی: {focus?.title ?? season.focusSkill}
              </Badge>
              <Badge variant="neutral">
                <span dir="ltr">{season.startKey}</span> تا <span dir="ltr">{season.endKey}</span>
              </Badge>
              <Badge variant="neutral">{season.totalWeeks} هفته</Badge>
            </div>
          </div>
          {reward ? (
            <div className={`rounded-2xl border border-border bg-surface/60 px-4 py-3 text-center nv-rarity-${reward.rarity}`}>
              <Gift className="mx-auto h-4 w-4 text-warning" aria-hidden />
              <p className="mt-1 text-[10px] text-muted-foreground">پاداش فصل</p>
              <p className={`text-xs font-extrabold ${reward.style}`}>{reward.title}</p>
            </div>
          ) : null}
        </div>

        <div className="mt-4 max-w-lg">
          <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
            <span>امتیاز فصل</span>
            <span dir="ltr">{context.seasonXp} / {SEASON_XP_GOAL}</span>
          </div>
          <Progress value={percent} label="پیشرفت فصل" />
          {context.seasonXp >= SEASON_XP_GOAL ? (
            <p className="mt-1.5 text-[10px] font-semibold text-success">
              به هدف نمایشی فصل رسیدی — امتیاز همچنان ادامه دارد.
            </p>
          ) : (
            <p className="mt-1.5 text-[10px] text-muted-foreground">
              <span dir="ltr">{Math.max(0, SEASON_XP_GOAL - context.seasonXp)}</span> امتیاز تا هدف این فصل.
            </p>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="surface-card p-5" aria-labelledby="nv-season-quests-heading">
          <h2 id="nv-season-quests-heading" className="mb-1 text-sm font-extrabold text-foreground">مأموریت‌های فصل</h2>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
            این مأموریت‌ها فقط در همین فصل معنا دارند و پس از آن ریست می‌شوند؛ امتیاز و سطح کلی ولی حفظ می‌شود.
          </p>
          <QuestList quests={board.season} emptyMessage="مأموریت فصلی برای این فصل تعریف نشده." />
        </section>

        <div className="space-y-4">
          <section className="surface-card p-5" aria-labelledby="nv-season-rules-heading">
            <h2 id="nv-season-rules-heading" className="mb-2 text-sm font-extrabold text-foreground">پایان فصل چه می‌شود؟</h2>
            <ul className="space-y-1.5 text-[11px] leading-5 text-muted-foreground">
              <li>• امتیاز کل، سطح، مهارت‌ها و دستاوردهای دائمی هرگز پاک نمی‌شوند.</li>
              <li>• مأموریت‌های فصلی و شمارندهٔ فصل صفر می‌شوند.</li>
              <li>• آیتم‌های پاداش فصل در کوله‌پشتی می‌مانند.</li>
              <li>• فصل بعد با موضوع و مهارت کانونی تازه شروع می‌شود.</li>
            </ul>
          </section>

          <section className="surface-card p-5" aria-labelledby="nv-season-focus-heading">
            <h2 id="nv-season-focus-heading" className="mb-2 text-sm font-extrabold text-foreground">چرا این مهارت؟</h2>
            <p className="text-[11px] leading-5 text-muted-foreground">
              {focus ? `شاخهٔ ${focus.title} در این فصل کانون است؛ دورهٔ «${focus.courseSlug}» و تمرین‌هایش بیشترین نقش را
              در امتیاز فصل دارند.` : "مهارت کانونی این فصل در حال آماده‌سازی است."}
            </p>
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
              امتیاز فصل از همان رویدادهای بررسی‌شدهٔ دفتر XP محاسبه می‌شود — نه از کلیک یا بازدید صفحه.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
