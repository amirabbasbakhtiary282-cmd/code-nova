import { CalendarDays, Layers, Sparkles, Swords } from "lucide-react";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { QuestList } from "@/components/novaverse/quest-list";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";

export const dynamic = "force-dynamic";

export default async function NovaVerseQuestsPage() {
  const { context, board, displayName } = await loadPlayerPage();

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: "مأموریت‌های امروز", value: board.daily.filter((quest) => quest.completed).length, total: board.daily.length },
          { label: "مأموریت‌های هفته", value: board.weekly.filter((quest) => quest.completed).length, total: board.weekly.length },
          { label: "پاداش آمادهٔ دریافت", value: board.claimableCount, total: null },
        ].map((item) => (
          <div key={item.label} className="surface-card p-4">
            <p className="text-[10px] text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-foreground">
              <span dir="ltr">
                {item.value}
                {item.total !== null ? `/${item.total}` : ""}
              </span>
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-5">
        <section className="surface-card p-5" aria-labelledby="nv-daily-quests">
          <h2 id="nv-daily-quests" className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
            <CalendarDays className="h-4 w-4 text-primary" aria-hidden /> مأموریت‌های روزانه
          </h2>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
            هر روز سه مأموریت از میان فعالیت‌های بررسی‌شده انتخاب می‌شود؛ پیشرفت فقط از رویدادهای تأییدشدهٔ امروز
            (به وقت تهران) خوانده می‌شود.
          </p>
          <QuestList quests={board.daily} emptyMessage="امروز مأموریتی در دسترس نیست." />
        </section>

        <section className="surface-card p-5" aria-labelledby="nv-weekly-quests">
          <h2 id="nv-weekly-quests" className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
            <Layers className="h-4 w-4 text-primary" aria-hidden /> مأموریت‌های هفتگی
          </h2>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">هفته از دوشنبه شروع می‌شود و یک‌بار در هفته تسویه می‌شود.</p>
          <QuestList quests={board.weekly} emptyMessage="برای این هفته مأموریتی ساخته نشده." />
        </section>

        <section className="surface-card p-5" aria-labelledby="nv-story-quests">
          <h2 id="nv-story-quests" className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
            <Swords className="h-4 w-4 text-primary" aria-hidden /> خط داستانی
          </h2>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
            مأموریت‌های داستانی پله‌پله باز می‌شوند؛ هر مرحله بازتاب واقعی مسیر یادگیری تو در نواورس است.
          </p>
          <QuestList quests={board.story} emptyMessage="خط داستانی در حال آماده‌سازی است." />
        </section>

        <section className="surface-card p-5" aria-labelledby="nv-season-quests">
          <h2 id="nv-season-quests" className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden /> مأموریت‌های فصل
          </h2>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
            این مأموریت‌ها کل فصل {context.season.title} را می‌سنجند و پس از پایان فصل صفر می‌شوند — دستاوردهای دائمی
            اما باقی می‌مانند.
          </p>
          <QuestList quests={board.season} emptyMessage="مأموریت فصلی در دسترس نیست." />
        </section>
      </div>
    </div>
  );
}
