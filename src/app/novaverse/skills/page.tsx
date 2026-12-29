import Link from "next/link";
import { ChevronLeft, Sparkles, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PlayerHeader } from "@/components/novaverse/player-header";
import { loadPlayerPage } from "@/server/services/novaverse/player-page";
import { getSkill } from "@/features/novaverse/skills";

export const dynamic = "force-dynamic";

export default async function NovaVerseSkillsPage() {
  const { context, displayName } = await loadPlayerPage();
  const strongest = [...context.skills].sort((a, b) => b.xp - a.xp)[0];

  return (
    <div>
      <PlayerHeader context={context} displayName={displayName} />

      <section className="surface-card mb-5 p-5">
        <p className="eyebrow mb-1">درخت مهارت</p>
        <h2 className="text-base font-extrabold text-foreground">
          {strongest ? `قوی‌ترین شاخه: ${strongest.title} (سطح ${strongest.level})` : "شاخه‌های مهارتی"}
        </h2>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          امتیاز مهارتی فقط از فعالیت بررسی‌شده به دست می‌آید و مسیر هر شاخه از همین صفحه به دورهٔ واقعی وصل است.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {context.skills.map((skill) => {
          const course = getSkill(skill.key);
          return (
            <section key={skill.key} className="surface-card flex flex-col p-5" aria-labelledby={`skill-${skill.key}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 id={`skill-${skill.key}`} className="text-sm font-extrabold text-foreground">{skill.title}</h3>
                  <p className="text-[10px] text-muted-foreground">{skill.levelTitle}</p>
                </div>
                <Badge variant={skill.mastered ? "success" : skill.level >= 2 ? "primary" : "neutral"}>
                  {skill.mastered ? <Star className="h-3 w-3" aria-hidden /> : null}
                  سطح <span dir="ltr">{skill.level}</span>
                </Badge>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>XP مهارت</span>
                  <span dir="ltr">{skill.xp}{skill.nextLevelAt ? ` / ${skill.nextLevelAt}` : " · استاد"}</span>
                </div>
                <Progress value={skill.mastered ? 100 : skill.percentToNext} label={`پیشرفت مهارت ${skill.title}`} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link href={course ? `/courses/${course.courseSlug}` : "/courses"} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface/60 px-2.5 py-1 text-[10px] font-semibold text-foreground hover:border-primary/40 hover:text-primary">
                  دورهٔ مرتبط <ChevronLeft className="h-3 w-3" aria-hidden />
                </Link>
                <Link href="/exercises" className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline">
                  تمرین <Sparkles className="h-3 w-3" aria-hidden />
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      <section className="surface-card mt-5 p-5">
        <h2 className="mb-2 text-sm font-extrabold text-foreground">این سطح‌ها چطور ساخته می‌شوند؟</h2>
        <ul className="space-y-1.5 text-[11px] leading-5 text-muted-foreground">
          <li>• تکمیل درس، قبولی آزمون و ارزیابی موفق تمرین، هر کدام امتیاز مهارتی می‌دهند.</li>
          <li>• تمرین فقط وقتی امتیاز می‌گیرد که سرور کد را تأیید کند؛ کلیک «حل شد» اعتباری ندارد.</li>
          <li>• سطح‌های مهارتی با آستانه‌های ثابت بالا می‌روند و در پایان فصل پاک نمی‌شوند.</li>
        </ul>
      </section>
    </div>
  );
}
