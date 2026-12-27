import { Skeleton } from "@/components/ui/skeleton";

export default function AdminUsersLoading() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-live="polite">
      <span className="sr-only">در حال بارگذاری کاربران…</span>
      <Skeleton className="h-20" />
      <Skeleton className="h-28" />
      <Skeleton className="h-64" />
    </div>
  );
}
