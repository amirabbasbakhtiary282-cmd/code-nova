import Link from "next/link";
import { Crown, Eye, EyeOff, ShieldQuestion, Swords, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { SocialPanel } from "@/components/novaverse/social-panel";
import { SquadPanel } from "@/components/novaverse/squad-panel";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { loadDuels, loadSocialOverview, loadSquadView } from "@/server/services/novaverse/social";
import { ACTIVITY_BAND_LABELS } from "@/server/services/novaverse/leagues";

export const dynamic = "force-dynamic";

export default async function NovaVerseLeaguesPage() {
  const { repos, userId, context, displayName, now, timeZone } = await loadPlayerPage();
  const [social, squad, duels] = await Promise.all([
    loadSocialOverview(repos, userId, { now, timeZone }),
    loadSquadView(repos, userId, { now, timeZone }),
    loadDuels(repos, userId, { now }),
  ]);

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="surface-card p-5" aria-labelledby="nv-standings-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="nv-standings-heading" className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Trophy className="h-4 w-4 text-warning" aria-hidden /> لیگ {context.league.tier.title}
            </h2>
            <Badge variant="neutral">هفتهٔ <span dir="ltr">{context.league.weekKey}</span></Badge>
          </div>
          <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
            گروه تو: {ACTIVITY_BAND_LABELS[context.league.band]} · {context.league.cohortSize} نفر. نام‌ها فقط با
            اجازهٔ خودشان نمایش داده می‌شوند.
          </p>
          <div className="nv-scroll-x">
            <table className="w-full min-w-72 border-collapse text-[11px]">
              <caption className="sr-only">جدول لیگ هفتگی</caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col" className="px-2 py-1 text-right font-medium">رتبه</th>
                  <th scope="col" className="px-2 py-1 text-right font-medium">بازیکن</th>
                  <th scope="col" className="px-2 py-1 text-left font-medium">XP هفته</th>
                  <th scope="col" className="px-2 py-1 text-left font-medium">سطح</th>
                </tr>
              </thead>
              <tbody>
                {context.league.standings.map((standing) => (
                  <tr key={`${standing.rank}-${standing.label}`} className={standing.isSelf ? "rounded-xl bg-primary/10 font-bold text-primary" : "text-foreground"}>
                    <td className="px-2 py-1.5 tabular-nums" dir="ltr">{standing.rank}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-1">
                        {standing.rank === 1 ? <Crown className="h-3 w-3 text-warning" aria-hidden /> : null}
                        {standing.label}
                        {standing.isSelf ? <span className="text-[9px] opacity-80">(تو)</span> : null}
                        {standing.shareProfile ? <Eye className="h-3 w-3 opacity-60" aria-hidden /> : <EyeOff className="h-3 w-3 opacity-50" aria-hidden />}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-left tabular-nums" dir="ltr">{standing.weeklyXp}</td>
                    <td className="px-2 py-1.5 text-left tabular-nums" dir="ltr">{standing.level}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {context.league.standings.length <= 1 ? (
            <p className="mt-2 rounded-xl border border-dashed border-border bg-surface/40 px-3 py-2 text-[10px] text-muted-foreground">
              هنوز کسی در این گروه نیست؛ با اولین امتیاز هفته، رقابت شروع می‌شود.
            </p>
          ) : null}
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
            گروه‌بندی بر پایهٔ سطح و فعالیت ۲۸ روز گذشته است؛ کسی با ویرایش درخواست نمی‌تواند وارد گروه سخت‌تر شود.
          </p>
        </section>

        <div className="space-y-4">
          <section className="surface-card p-5" aria-labelledby="nv-public-heading">
            <h2 id="nv-public-heading" className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <ShieldQuestion className="h-4 w-4 text-info" aria-hidden /> جدول عمومی (اختیاری)
            </h2>
            {context.league.publicTop.length === 0 ? (
              <p className="text-[11px] leading-5 text-muted-foreground">
                هنوز کسی نامش را عمومی نکرده. در کوله‌پشتی می‌توانی این گزینه را روشن کنی — پیش‌فرض خاموش است.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {context.league.publicTop.map((entry) => (
                  <li key={`${entry.rank}-${entry.label}`} className="flex items-center justify-between rounded-xl border border-border bg-surface/50 px-3 py-1.5 text-[11px]">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      <span className="tabular-nums text-muted-foreground" dir="ltr">#{entry.rank}</span>
                      {entry.label}
                      {entry.isSelf ? <span className="text-[9px] text-primary">(تو)</span> : null}
                    </span>
                    <span className="tabular-nums text-muted-foreground" dir="ltr">{entry.weeklyXp} XP</span>
                  </li>
                ))}
              </ol>
            )}
            <Link href="/novaverse/inventory" className="mt-3 inline-flex text-[11px] font-semibold text-primary hover:underline">
              تنظیم نمایش نام ←
            </Link>
          </section>

          <section className="surface-card p-5" aria-labelledby="nv-duels-heading">
            <h2 id="nv-duels-heading" className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Swords className="h-4 w-4 text-secondary-accent" aria-hidden /> دوئل‌ها
            </h2>
            {duels.length === 0 ? (
              <p className="text-[11px] leading-5 text-muted-foreground">
                دوئلی نداری. از فهرست دوستان، «دوئل» را بزن؛ هر دو نفر یک تمرین واقعی را حل می‌کنند و برندهٔ
                بررسی‌شده اول، امتیاز می‌گیرد.
              </p>
            ) : (
              <ul className="space-y-2">
                {duels.map((duel) => (
                  <li key={duel.id} id={`duel-${duel.id}`} className="rounded-2xl border border-border bg-surface/50 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold text-foreground">{duel.exerciseTitle}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {duel.role === "challenger" ? "حریف" : "چالش‌دهنده"}: {duel.opponent.name} · وضعیت: {duel.status}
                        </p>
                      </div>
                      <Badge variant={duel.won ? "success" : duel.lost ? "error" : duel.canSubmit ? "primary" : "neutral"}>
                        {duel.won ? "بردی" : duel.lost ? "باختی" : duel.canSubmit ? "نوبت تو" : "در انتظار"}
                      </Badge>
                    </div>
                    {duel.canSubmit ? (
                      <Link href={duel.href} className="mt-1.5 inline-flex text-[10px] font-semibold text-primary hover:underline">
                        حل تمرین دوئل در آزمایشگاه ←
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SocialPanel
          friends={social.friends}
          incoming={social.incomingRequests.map((request) => ({ requesterId: request.requesterId, name: request.name }))}
          blocked={social.blocked}
          friendLimit={social.friendLimit}
        />
        <SquadPanel key={squad?.squad.code ?? "no-squad"} initial={squad ? {
          name: squad.squad.name,
          code: squad.squad.code,
          members: squad.members,
          weeklyXp: squad.weeklyXp,
          goal: squad.goal,
          percent: squad.percent,
          claimed: squad.claimed,
          maxMembers: squad.maxMembers,
        } : null} />
      </div>

      <section className="surface-card mt-4 p-5" aria-labelledby="nv-fair-heading">
        <h2 id="nv-fair-heading" className="mb-2 text-sm font-extrabold text-foreground">قواعد منصفانه</h2>
        <ul className="space-y-1.5 text-[11px] leading-5 text-muted-foreground">
          <li>• هر هفته فقط یک‌بار وارد گروه لیگ می‌شوی؛ وسط هفته گروه عوض نمی‌شود.</li>
          <li>• امتیاز لیگ از همان دفتر XP می‌آید، پس تکرار درخواست امتیاز اضافه نمی‌سازد.</li>
          <li>• دوئل فقط بین دوستان است و ارزیابی کد دو طرفه و سمت سرور انجام می‌شود.</li>
          <li>• گزارش تخلف ثبت می‌شود و مسدودسازی بلافاصله طرفین را از هم جدا می‌کند.</li>
        </ul>
      </section>
    </div>
  );
}
