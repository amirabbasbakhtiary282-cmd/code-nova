import Link from "next/link";
import { Award, Crown, Eye, EyeOff, ShieldCheck, Swords, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { getShopItem } from "@/features/novaverse/catalog";

export const dynamic = "force-dynamic";

export default async function NovaVerseProfilePage() {
  const { context, displayName } = await loadPlayerPage();
  const title = context.profile.equippedTitle ? getShopItem(context.profile.equippedTitle) : null;
  const frame = context.profile.equippedFrame ? getShopItem(context.profile.equippedFrame) : null;
  const unlocked = context.achievements.views.filter((view) => view.unlocked);
  const defeated = context.bosses.filter((boss) => boss.defeated);

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <section className="surface-card p-5" aria-labelledby="nv-profile-identity">
          <h2 id="nv-profile-identity" className="mb-3 text-sm font-extrabold text-foreground">هویت نواورس</h2>
          <dl className="space-y-2 text-[11px]">
            {[
              ["سطح", context.level],
              ["امتیاز کل", context.xpTotal],
              ["سکه", context.coins],
              ["فصل", context.season.title],
              ["دستاوردها", `${context.achievements.unlockedCount} از ${context.achievements.total}`],
              ["باس‌ها", `${defeated.length} از ${context.bosses.length}`],
              ["رتبهٔ لیگ", context.league.selfRank ? `${context.league.selfRank} از ${context.league.cohortSize}` : "—"],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between rounded-xl border border-border bg-surface/50 px-3 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-bold text-foreground" dir="auto">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 rounded-2xl border border-border bg-surface/50 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-foreground">
              {context.profile.shareProfile ? <Eye className="h-3.5 w-3.5 text-info" aria-hidden /> : <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />}
              نمایش نام در جدول عمومی: {context.profile.shareProfile ? "روشن" : "خاموش"}
            </p>
            <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">
              در لیگ خصوصی همیشه ناشناس می‌مانی؛ این گزینه فقط جدول عمومی اختیاری را کنترل می‌کند.
            </p>
            <Link href="/novaverse/inventory" className="mt-1.5 inline-flex text-[10px] font-semibold text-primary hover:underline">
              تغییر تنظیمات حریم خصوصی ←
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {title ? (
              <Badge variant="neutral"><Crown className="h-3 w-3" aria-hidden /> <span className={title.style}>{title.title}</span></Badge>
            ) : (
              <Badge variant="neutral">بدون عنوان</Badge>
            )}
            {frame ? <Badge variant="neutral">قاب: <span className={frame.style}>{frame.title}</span></Badge> : null}
            <Badge variant="neutral"><ShieldCheck className="h-3 w-3" aria-hidden /> پروفایل فقط برای خودت</Badge>
          </div>
        </section>

        <div className="space-y-4">
          <section className="surface-card p-5" aria-labelledby="nv-profile-skills">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="nv-profile-skills" className="text-sm font-extrabold text-foreground">مهارت‌ها</h2>
              <Link href="/novaverse/skills" className="text-[10px] font-semibold text-primary hover:underline">درخت مهارت ←</Link>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {context.skills.map((skill) => (
                <li key={skill.key} className="rounded-xl border border-border bg-surface/50 px-2.5 py-2 text-[10px]">
                  <p className="font-bold text-foreground">{skill.title}</p>
                  <p className="text-muted-foreground">سطح <span dir="ltr">{skill.level}</span> · <span dir="ltr">{skill.xp}</span> XP</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="surface-card p-5" aria-labelledby="nv-profile-bosses">
            <h2 id="nv-profile-bosses" className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Swords className="h-4 w-4 text-secondary-accent" aria-hidden /> فتوحات
            </h2>
            {defeated.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">هنوز باسی شکست نخورده؛ از نقشهٔ جهان شروع کن.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {defeated.map((boss) => (
                  <li key={boss.key}>
                    <Badge variant="success"><Trophy className="h-3 w-3" aria-hidden /> {boss.title}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-card p-5" aria-labelledby="nv-profile-achievements">
            <h2 id="nv-profile-achievements" className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Award className="h-4 w-4 text-warning" aria-hidden /> آخرین دستاوردها
            </h2>
            {unlocked.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">هنوز دستاوردی باز نشده است.</p>
            ) : (
              <ul className="space-y-1.5">
                {unlocked.slice(-4).reverse().map((achievement) => (
                  <li key={achievement.key} className={`rounded-xl border bg-surface/50 px-3 py-1.5 nv-rarity-${achievement.rarity}`}>
                    <p className="text-[11px] font-bold text-foreground">{achievement.title}</p>
                    <p className="text-[10px] text-muted-foreground">{achievement.description}</p>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/novaverse/achievements" className="mt-2 inline-flex text-[10px] font-semibold text-primary hover:underline">همهٔ دستاوردها ←</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
