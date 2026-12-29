export default function NovaVerseLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">در حال بارگذاری نواورس…</span>
      <div className="gradient-card h-40 animate-pulse rounded-[2rem]" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-36 animate-pulse rounded-[1.75rem] bg-surface/70" />
        <div className="h-36 animate-pulse rounded-[1.75rem] bg-surface/70" />
        <div className="h-36 animate-pulse rounded-[1.75rem] bg-surface/70" />
      </div>
      <div className="h-64 animate-pulse rounded-[1.75rem] bg-surface/60" />
    </div>
  );
}
