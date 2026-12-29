import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shared route-transition loading state. It mirrors the page container and
 * card rhythm of the real surfaces so navigation feels continuous instead
 * of flashing a blank screen; content-specific Suspense fallbacks still
 * take precedence inside long pages (Lab, lesson panels).
 */
export default function Loading() {
  return (
    <main className="page-container" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="max-w-2xl space-y-4">
        <Skeleton className="h-5 w-36 rounded-full" />
        <Skeleton className="h-11 w-4/5" />
        <Skeleton className="h-5 w-3/5 rounded-full" />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
      <Skeleton className="mt-4 h-64" />
      <span className="sr-only" role="status">
        در حال بارگذاری محتوا…
      </span>
    </main>
  );
}
