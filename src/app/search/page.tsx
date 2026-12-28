import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, FileText, GraduationCap, Newspaper, Route, Search, Users } from "lucide-react";
import { searchGlobal, SEARCH_TYPES, MIN_QUERY_LENGTH } from "@/server/services/search";
import type { SearchGroup, SearchResultType } from "@/server/repositories";
import { Badge } from "@/components/ui/badge";
import { PageIntro } from "@/components/layout/page-intro";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "جست‌وجو",
  description: "جست‌وجوی سراسری در دوره‌ها، درس‌ها، مسیرهای یادگیری، پروژه‌های پایانی، مقاله‌های وبلاگ و نویسندگان.",
};

export const dynamic = "force-dynamic";

const TYPE_ICONS: Record<SearchResultType, typeof BookOpen> = {
  course: BookOpen,
  lesson: FileText,
  path: Route,
  project: GraduationCap,
  post: Newspaper,
  user: Users,
};

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const qRaw = typeof params.q === "string" ? params.q : "";
  const typeRaw = typeof params.type === "string" ? params.type : "all";
  const activeType = (SEARCH_TYPES.some((t) => t.key === typeRaw) ? typeRaw : "all") as SearchResultType | "all";
  const query = qRaw.trim();
  const result = query.length >= MIN_QUERY_LENGTH ? await searchGlobal(query, activeType) : null;

  return (
    <main className="page-container page-container--narrow">
      <PageIntro
        eyebrow="جست‌وجوی سراسری"
        title="هر چیزی را در کدنوا پیدا کن"
        description="دوره، درس، مسیر یادگیری، پروژه‌ی پایانی، مقاله و نویسنده — با نرمال‌سازی فارسی (ی/ک، اعراب، نیم‌فاصله و ارقام نادیده گرفته می‌شوند)."
      />

      <form action="/search" method="get" role="search" className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="search-input" className="sr-only">عبارت جست‌وجو</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            id="search-input"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="مثلاً react یا «فرانت‌اند» یا عنوان یک مقاله…"
            autoFocus
            maxLength={120}
            className="field w-full py-3 pe-11 ps-4 text-base"
          />
        </div>
        <input type="hidden" name="type" value={activeType} />
        <button type="submit" className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90">جست‌وجو</button>
      </form>

      <nav aria-label="فیلتر نوع محتوا" className="mt-4 flex flex-wrap gap-2">
        <TypeChip href={`/search?q=${encodeURIComponent(query)}&type=all`} active={activeType === "all"} label="همه" />
        {SEARCH_TYPES.map((type) => (
          <TypeChip key={type.key} href={`/search?q=${encodeURIComponent(query)}&type=${type.key}`} active={activeType === type.key} label={type.label} />
        ))}
      </nav>

      <div className="mt-6">
        {!result ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="mt-3 text-sm leading-7 text-muted-foreground">یک عبارت حداقل {MIN_QUERY_LENGTH} حرفی وارد کن؛ مثلاً «جاوااسکریپت»، «فرم» یا «وبلاگ».</p>
          </div>
        ) : result.totalHits === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <p className="text-sm font-semibold text-foreground">برای «{result.query}» نتیجه‌ای پیدا نشد</p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">املای دیگری امتحان کن یا به بخش <Link href="/courses" className="text-primary hover:underline">دوره‌ها</Link> برو. جست‌وجو فقط محتوای منتشرشده را می‌بیند.</p>
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{result.totalHits.toLocaleString("fa-IR")} نتیجه برای «{result.query}»</p>
            <div className="mt-3 space-y-5">
              {result.groups.filter((group) => group.hits.length > 0).map((group) => (
                <GroupSection key={group.type} group={group} showAll={activeType === "all"} query={result.query} />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function TypeChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link href={href} aria-current={active ? "true" : undefined}
      className={cn("rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
        active ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground")}>
      {label}
    </Link>
  );
}

function GroupSection({ group, showAll, query }: { group: SearchGroup; showAll: boolean; query: string }) {
  const Icon = TYPE_ICONS[group.type];
  const label = SEARCH_TYPES.find((t) => t.key === group.type)?.label ?? group.type;
  return (
    <section aria-label={label}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-foreground"><Icon className="h-4 w-4 text-primary" aria-hidden />{label}</h2>
        <span className="flex items-center gap-2">
          <Badge variant="neutral">{group.total.toLocaleString("fa-IR")} نتیجه</Badge>
          {showAll && group.total > group.hits.length ? (
            <Link href={`/search?q=${encodeURIComponent(query)}&type=${group.type}`} className="text-xs font-semibold text-primary hover:underline">همه‌ی نتایج ←</Link>
          ) : null}
        </span>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
        {group.hits.map((hit) => (
          <li key={`${hit.type}-${hit.url}-${hit.title}`}>
            <Link href={hit.url} className="block px-4 py-3 transition-colors hover:bg-surface-elevated">
              <p className="text-sm font-semibold leading-6 text-foreground">{hit.title}</p>
              {hit.subtitle ? <p className="mt-0.5 line-clamp-2 text-xs leading-6 text-muted-foreground">{hit.subtitle}</p> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
