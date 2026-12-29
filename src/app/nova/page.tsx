import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpenText,
  BrainCircuit,
  Code2,
  Gauge,
  MessagesSquare,
  Route,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { PageIntro } from "@/components/layout/page-intro";
import { NovaPanel } from "@/components/nova/nova-panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { getNovaProviderStatus, NOVA_INTENTS } from "@/server/ai/provider";
import type { NovaIntent } from "@/server/ai/types";

export const metadata: Metadata = {
  title: "Nova AI — دستیار آموزشی کدنوا",
  description:
    "ابزارهای آموزشی Nova AI: توضیح سه‌سطحی، جست‌وجو در محتوای کدنوا، تحلیل کد و پیچیدگی، مسیر یادگیری شخصی، آزمون تمرینی و تحلیل پیشرفت — همه با موتور داخلی و بدون نیاز به API خارجی.",
};

const TOOLS = [
  {
    icon: BookOpenText,
    title: "Nova Tutor",
    intent: "tutor.answer" as NovaIntent,
    description: "پرسش از درس، توضیح سه‌سطحی (ساده تا پیشرفته) و جست‌وجو در کل محتوای کدنوا با نمایش منبع و امتیاز ارتباط.",
  },
  {
    icon: Code2,
    title: "Nova Code",
    intent: "code.review" as NovaIntent,
    description: "بررسی کد و خطا، پیشنهاد بهینه‌سازی و سنجش شفاف پیچیدگی/خوانایی. کد روی سرور اجرا نمی‌شود؛ فقط تحلیل ایستا انجام می‌شود.",
  },
  {
    icon: Route,
    title: "Nova Path",
    intent: "path.next" as NovaIntent,
    description: "قدم بعدی یادگیری بر اساس پیشرفت واقعی تو، پیش‌نیازها و مسیر انتخابی — با دلیل قابل بررسی، نه حدس.",
  },
  {
    icon: Trophy,
    title: "Nova Quiz",
    intent: "quiz.generate" as NovaIntent,
    description: "سؤال تمرینی و تحلیل اشتباه‌های تکرارشونده از آزمون‌های واقعی ثبت‌شده‌ات؛ سؤال فقط از محتوای معتبر درس ساخته می‌شود.",
  },
  {
    icon: Gauge,
    title: "Nova Insights",
    intent: "insights.analyze" as NovaIntent,
    description: "روند یادگیری، تخمین تسلط هر مبحث با فرمول شفاف و کفایت شواهد، و پیشنهاد قدم بعدی مستند به دادهٔ واقعی.",
  },
  {
    icon: MessagesSquare,
    title: "Nova Feedback",
    intent: null,
    description: "دسته‌بندی و تحلیل بازخوردها پس از حذف اطلاعات حساس؛ ابزار ویژهٔ تیم کدنوا است و برای عموم فعال نیست.",
  },
] as const;

export default async function NovaHubPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTool = typeof params.tool === "string" ? params.tool : undefined;
  const initialIntent =
    rawTool && (NOVA_INTENTS as readonly string[]).includes(rawTool) ? (rawTool as NovaIntent) : undefined;
  const rawQuery = typeof params.q === "string" ? params.q.trim().slice(0, 500) : undefined;
  const initialQuery = rawQuery && rawQuery.length >= 2 ? rawQuery : undefined;
  const status = getNovaProviderStatus();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <PageIntro
        eyebrow="Nova AI"
        title="دستیار آموزشی هوشمند کدنوا"
        description="شش ابزار آموزشی که روی محتوای واقعی کدنوا کار می‌کنند: موتور داخلی قاعده‌محور، بازیابی منبع‌دار پاسخ‌ها و پیشنهادهای مستند به پیشرفت واقعی تو — بدون نیاز به هیچ API خارجی."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={status.externalEnabled ? "warning" : "primary"}>
              {status.externalEnabled ? `ارائه‌دهندهٔ خارجی: ${status.activeModel}` : "موتور داخلی CodeNova فعال است"}
            </Badge>
            <Badge variant="neutral">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> بدون ادعای مدل زبانی خارجی
            </Badge>
          </div>
        }
      />

      <section aria-labelledby="nova-tools-title" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <h2 id="nova-tools-title" className="sr-only">
          ابزارهای Nova AI
        </h2>
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const card = (
            <>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-[1.35rem] bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {tool.title}
              </CardTitle>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{tool.description}</p>
              {tool.intent ? (
                <span className="mt-3 inline-block text-sm font-bold text-primary">استفاده از ابزار ←</span>
              ) : (
                <span className="mt-3 inline-block text-xs font-semibold text-muted-foreground">ویژهٔ تیم کدنوا</span>
              )}
            </>
          );
          return tool.intent ? (
            <Link
              key={tool.title}
              href={`/nova?tool=${tool.intent}#nova-panel`}
              className="block rounded-[1.75rem] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="liquid-card h-full">{card}</Card>
            </Link>
          ) : (
            <Card key={tool.title} className="liquid-card h-full opacity-90">
              {card}
            </Card>
          );
        })}
      </section>

      <section id="nova-panel" aria-label="پنل Nova AI" className="scroll-mt-24">
        <NovaPanel standalone initialIntent={initialIntent} initialQuery={initialQuery} />
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Nova AI چطور کار می‌کند؟">
        <Card className="liquid-card">
          <CardTitle className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" aria-hidden /> بازیابی از محتوای خود کدنوا
          </CardTitle>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            پاسخ‌ها از درس‌ها، تمرین‌ها، مفاهیم و مقاله‌های منتشرشدهٔ همین پلتفرم ساخته می‌شوند و منبع‌شان زیر هر پاسخ با
            امتیاز ارتباط نمایش داده می‌شود. وقتی چیزی در محتوا نباشد، Nova صادقانه می‌گوید «پیدا نکردم» به‌جای ساختن پاسخ.
          </p>
        </Card>
        <Card className="liquid-card">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden /> امنیت و حریم خصوصی
          </CardTitle>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            پیام و کد تو پیش از پردازش از رمزها و اطلاعات حساس پاک‌سازی می‌شود، سقف مصرف روزانه دارد و کد ارسالی هرگز روی
            سرور اجرا نمی‌شود — فقط تحلیل ایستای قاعده‌محور انجام می‌شود.
          </p>
        </Card>
        <Card className="liquid-card">
          <CardTitle className="flex items-center gap-2">
            <Route className="h-5 w-5 text-primary" aria-hidden /> آماده برای آینده
          </CardTitle>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            یک لایهٔ آداپتور Provider با اولویت و Fallback طراحی شده است؛ وقتی کلید API سمت سرور تنظیم شود، ارائه‌دهندهٔ
            خارجی وصل می‌شود و اگر خطا بدهد، موتور داخلی پاسخ می‌دهد. تا آن روز، همه‌چیز روی موتور داخلی کار می‌کند.
          </p>
        </Card>
      </section>
    </main>
  );
}
