import { Award } from "lucide-react";
import { AchievementGrid } from "@/components/novaverse/achievement-grid";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";

export const dynamic = "force-dynamic";

export default async function NovaVerseAchievementsPage() {
  const { context, displayName } = await loadPlayerPage();
  const unlocked = context.achievements.unlockedCount;
  const total = context.achievements.total;

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="surface-card mb-5 p-5">
        <p className="eyebrow mb-1 flex items-center gap-1.5">
          <Award className="h-3.5 w-3.5" aria-hidden /> دستاوردها
        </p>
        <h2 className="text-base font-extrabold text-foreground">
          <span dir="ltr">{unlocked}</span> از <span dir="ltr">{total}</span> دستاورد باز شده
        </h2>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          هر دستاورد از شواهد واقعی محاسبه می‌شود و فقط یک‌بار باز می‌شود. پاداش‌ها ظاهری‌اند و روی امتیاز
          بازی اثری ندارند.
        </p>
      </section>

      <AchievementGrid views={context.achievements.views} />
    </div>
  );
}
