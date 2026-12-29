import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { AdminLessonRow } from "@/server/repositories";
import { ContentStatusBadge } from "./content-badges";

/** Lessons as a table on wide screens and stacked cards on small ones. */
export function LessonTable({ lessons }: { lessons: AdminLessonRow[] }) {
  return (
    <>
      <div className="flex flex-col gap-3 md:hidden">
        {lessons.map((lesson) => (
          <Card key={`${lesson.courseSlug}/${lesson.slug}`} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-bold text-foreground">{lesson.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                  {lesson.courseSlug}/{lesson.slug}
                </p>
              </div>
              <ContentStatusBadge status={lesson.status} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="tabular-nums">ترتیب {lesson.orderIndex} · {lesson.durationMinutes} دقیقه</span>
              <Link href={`/admin/content/lessons/${lesson.courseSlug}/${lesson.slug}`} className="font-semibold text-primary hover:underline">
                ویرایش
              </Link>
            </div>
          </Card>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-[1.75rem] border border-border md:block">
        <table className="w-full min-w-[52rem] text-start text-sm">
          <thead className="bg-surface-elevated text-xs font-semibold text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 text-start">ترتیب</th>
              <th scope="col" className="px-4 py-3 text-start">درس</th>
              <th scope="col" className="px-4 py-3 text-start">دوره</th>
              <th scope="col" className="px-4 py-3 text-start">مدت</th>
              <th scope="col" className="px-4 py-3 text-start">وضعیت</th>
              <th scope="col" className="px-4 py-3 text-start">مدیریت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lessons.map((lesson) => (
              <tr key={`${lesson.courseSlug}/${lesson.slug}`} className="hover:bg-surface-elevated/60">
                <td className="px-4 py-3 tabular-nums text-muted-foreground">{lesson.orderIndex}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-foreground">{lesson.title}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">
                    {lesson.slug}
                  </p>
                </td>
                <td className="px-4 py-3 text-muted-foreground" dir="ltr">{lesson.courseSlug}</td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">{lesson.durationMinutes}′</td>
                <td className="px-4 py-3"><ContentStatusBadge status={lesson.status} /></td>
                <td className="px-4 py-3">
                  <Link href={`/admin/content/lessons/${lesson.courseSlug}/${lesson.slug}`} className="font-semibold text-primary hover:underline">
                    ویرایش
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
