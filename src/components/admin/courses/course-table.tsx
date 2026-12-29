import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { AdminCourseRow } from "@/server/repositories";
import { CourseStatusBadge, languageLabel, levelLabel } from "./course-badges";

/**
 * Courses as a table on wide screens and stacked cards on small ones. Only
 * operational metadata is shown; lesson bodies stay in the content files and
 * the content module.
 */
export function CourseTable({ courses }: { courses: AdminCourseRow[] }) {
  return (
    <>
      <div className="flex flex-col gap-3 md:hidden">
        {courses.map((course) => (
          <Card key={course.slug} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-bold text-foreground">{course.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                  {course.slug}
                </p>
              </div>
              <CourseStatusBadge published={course.published} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{languageLabel(course.language)}</span>
              <span aria-hidden>·</span>
              <span>{levelLabel(course.level)}</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{course.lessonCountActual} درس</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">ترتیب {course.order}</span>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="tabular-nums">{course.exerciseCount} تمرین</span>
              <Link href={`/admin/courses/${course.slug}`} className="font-semibold text-primary hover:underline">
                جزئیات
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
              <th scope="col" className="px-4 py-3 text-start">دوره</th>
              <th scope="col" className="px-4 py-3 text-start">زبان / سطح</th>
              <th scope="col" className="px-4 py-3 text-start">درس‌ها</th>
              <th scope="col" className="px-4 py-3 text-start">تمرین‌ها</th>
              <th scope="col" className="px-4 py-3 text-start">وضعیت</th>
              <th scope="col" className="px-4 py-3 text-start">مدیریت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {courses.map((course) => (
              <tr key={course.slug} className="hover:bg-surface-elevated/60">
                <td className="px-4 py-3 tabular-nums text-muted-foreground">{course.order}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-foreground">{course.title}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">
                    {course.slug}
                  </p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {languageLabel(course.language)} <span aria-hidden>·</span> {levelLabel(course.level)}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">
                  {course.lessonCountActual}
                  {course.lessonCount !== course.lessonCountActual ? (
                    <span className="text-xs text-warning" title="تعداد ذخیره‌شده با تعداد واقعی متفاوت است"> (*)</span>
                  ) : null}
                </td>
                <td className="px-4 py-3 tabular-nums text-muted-foreground">{course.exerciseCount}</td>
                <td className="px-4 py-3"><CourseStatusBadge published={course.published} /></td>
                <td className="px-4 py-3">
                  <Link href={`/admin/courses/${course.slug}`} className="font-semibold text-primary hover:underline">
                    جزئیات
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
