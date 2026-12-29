import Link from "next/link";
import { Compass, Lock, MapPin, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { BOSSES } from "@/features/novaverse/bosses";
import { WORLD_REGIONS, type RegionView } from "@/features/novaverse/worlds";
import { getSkill } from "@/features/novaverse/skills";

export const dynamic = "force-dynamic";

const STATE_LABEL: Record<RegionView["state"], string> = {
  locked: "قفل",
  unlocked: "باز",
  cleared: "فتح‌شده",
};

function pathForRegions(): string {
  return WORLD_REGIONS.map((region, index) => `${index === 0 ? "M" : "L"} ${region.x} ${region.y}`).join(" ");
}

export default async function NovaVerseWorldPage() {
  const { context, displayName } = await loadPlayerPage();
  const bossByKey = new Map(BOSSES.map((boss) => [boss.key, boss]));

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="surface-card mb-6 p-5" aria-labelledby="nv-map-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow mb-1">نقشهٔ جهان</p>
            <h2 id="nv-map-heading" className="text-base font-extrabold text-foreground">از دهکدهٔ شروع تا قلهٔ الگوریتم</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="success">فتح‌شده</Badge>
            <Badge variant="primary">باز</Badge>
            <Badge variant="neutral">قفل</Badge>
          </div>
        </div>
        <p className="mb-4 text-[11px] leading-5 text-muted-foreground">
          هر منطقه با سطح و مهارت باز می‌شود و باس مخصوص خودش را دارد. قفل‌ها همیشه دلیل دقیقشان را نشان می‌دهند —
          هیچ‌چیز پشت «بعداً» پنهان نمی‌شود.
        </p>

        <div className="nv-map" role="list" aria-label="مناطق نواورس">
          <svg className="nv-map__paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <path d={pathForRegions()} fill="none" stroke="hsl(var(--primary) / 0.35)" strokeWidth="0.4" strokeDasharray="1.6 1.6" vectorEffect="non-scaling-stroke" />
          </svg>
          {context.world.map((region) => {
            const boss = bossByKey.get(region.bossKey);
            const locked = region.state === "locked";
            const content = (
              <>
                <span className="nv-node__glyph" aria-hidden>
                  {region.glyph}
                </span>
                <span className="nv-node__title">{region.title}</span>
                <span className="nv-node__meta">
                  {STATE_LABEL[region.state]} · سطح {region.requiredLevel}
                  {boss ? ` · ${boss.title}` : ""}
                </span>
              </>
            );
            return (
              <div
                key={region.key}
                role="listitem"
                className={`nv-node ${locked ? "nv-node--locked" : ""} ${region.state === "cleared" ? "nv-node--cleared" : ""}`}
                style={{ left: `${region.x}%`, top: `${region.y}%` }}
                data-accent={region.accent}
              >
                {locked ? (
                  <div aria-disabled="true">{content}</div>
                ) : (
                  <Link href={`/novaverse/bosses#${region.bossKey}`} className="flex flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[1.75rem]">
                    {content}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {context.world.map((region) => (
          <section
            key={region.key}
            className={`surface-card p-5 ${region.state === "locked" ? "opacity-90" : ""}`}
            aria-labelledby={`region-${region.key}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id={`region-${region.key}`} className="text-sm font-extrabold text-foreground">
                  <span aria-hidden>{region.glyph} </span>
                  {region.title}
                </h3>
                <p className="text-[10px] text-muted-foreground">{region.subtitle}</p>
              </div>
              <Badge variant={region.state === "cleared" ? "success" : region.state === "unlocked" ? "primary" : "neutral"}>
                {region.state === "cleared" ? <Unlock className="h-3 w-3" aria-hidden /> : region.state === "locked" ? <Lock className="h-3 w-3" aria-hidden /> : <MapPin className="h-3 w-3" aria-hidden />}
                {STATE_LABEL[region.state]}
              </Badge>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{region.description}</p>
            <ul className="mt-2 space-y-1">
              {region.gates.map((gate) => (
                <li key={gate.kind} className="flex items-center justify-between rounded-xl border border-border bg-surface/50 px-2.5 py-1.5 text-[10px]">
                  <span className={gate.met ? "text-success" : "text-muted-foreground"}>
                    {gate.kind === "skill" ? `مهارت: ${gate.label}` : gate.label}
                  </span>
                  <span dir="ltr" className="tabular-nums text-muted-foreground">
                    {gate.met ? "✓" : `${gate.current}/${gate.target}`}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {region.courseSlugs.map((slug) => (
                <Link key={slug} href={`/courses/${slug}`} className="rounded-full border border-border bg-surface/60 px-2.5 py-1 text-[10px] font-semibold text-foreground hover:border-primary/40 hover:text-primary">
                  دورهٔ {slug}
                </Link>
              ))}
              {region.skillGates.map((gate) => (
                <span key={gate.skillKey} className="rounded-full border border-border bg-surface/60 px-2.5 py-1 text-[10px] text-muted-foreground">
                  {getSkill(gate.skillKey)?.title ?? gate.skillKey} · سطح {gate.level}
                </span>
              ))}
            </div>
            {region.state !== "locked" ? (
              <Link href={`/novaverse/bosses#${region.bossKey}`} className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                <Compass className="h-3.5 w-3.5" aria-hidden /> دیدن باس این منطقه
              </Link>
            ) : null}
          </section>
        ))}
      </div>
    </div>
  );
}
