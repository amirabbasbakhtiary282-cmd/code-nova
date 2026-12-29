import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { AdminExerciseRow } from "@/server/repositories";
import { ContentStatusBadge, DIFFICULTY_LABELS } from "./content-badges";
import { languageLabel } from "@/components/admin/courses/course-badges";

/** Exercises as a table on wide screens and stacked cards on small ones. */
export function ExerciseTable({ exercises }: { exercises: AdminExerciseRow[] }) {
  return (
    <>
      <div className="flex flex-col gap-3 md:hidden">
        {exercises.map((exercise) => (
          <Card key={exercise.slug} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-bold text-foreground">{exercise.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                  {exercise.slug}
                </p>
              </div>
              <ContentStatusBadge status={exercise.status} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>{languageLabel(exercise.language)} · {DIFFICULTY_LABELS[exercise.difficulty] ?? exercise.difficulty}</span>
              <Link href={`/admin/content/exercises/${exercise.slug}`} className="font-semibold text-primary hover:underline">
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
              <th scope="col" className="px-4 py-3 text-start">تمرین</th>
              <th scope="col" className="px-4 py-3 text-start">دوره / درس</th>
              <th scope="col" className="px-4 py-3 text-start">زبان</th>
              <th scope="col" className="px-4 py-3 text-start">دشواری</th>
              <th scope="col" className="px-4 py-3 text-start">اجراگر</th>
              <th scope="col" className="px-4 py-3 text-start">وضعیت</th>
              <th scope="col" className="px-4 py-3 text-start">مدیریت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {exercises.map((exercise) => (
              <tr key={exercise.slug} className="hover:bg-surface-elevated/60">
                <td className="px-4 py-3">
                  <p className="font-semibold text-foreground">{exercise.title}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">{exercise.slug}</p>
                </td>
                <td className="px-4 py-3 text-muted-foreground" dir="ltr">
                  {exercise.courseSlug}{exercise.lessonSlug ? ` / ${exercise.lessonSlug}` : ""}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{languageLabel(exercise.language)}</td>
                <td className="px-4 py-3 text-muted-foreground">{DIFFICULTY_LABELS[exercise.difficulty] ?? exercise.difficulty}</td>
                <td className="px-4 py-3 text-muted-foreground">{exercise.runnerAvailable ? "مرورگر" : "—"}</td>
                <td className="px-4 py-3"><ContentStatusBadge status={exercise.status} /></td>
                <td className="px-4 py-3">
                  <Link href={`/admin/content/exercises/${exercise.slug}`} className="font-semibold text-primary hover:underline">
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
