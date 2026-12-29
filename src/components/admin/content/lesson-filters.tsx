import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Input } from "@/components/ui/input";

export interface LessonFilterValues {
  q: string;
  status: string;
  course: string;
}

export interface CourseOption {
  slug: string;
  title: string;
}

/**
 * Plain GET form: filters live in the URL, survive reloads and work without
 * client JavaScript. The server validates every value (parseAdminLessonListQuery).
 */
export function LessonFilters({ values, courses, basePath, itemLabel }: {
  values: LessonFilterValues;
  courses: CourseOption[];
  basePath: string;
  itemLabel: string;
}) {
  return (
    <form method="get" action={basePath} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-end">
      <Input
        name="q"
        type="search"
        label="جست‌وجو (عنوان یا شناسه)"
        placeholder="مثلاً متغیرها یا html"
        defaultValue={values.q}
        maxLength={100}
        autoComplete="off"
      />
      <div className="flex flex-col gap-2">
        <label htmlFor="course" className="text-sm font-semibold text-foreground">
          دوره
        </label>
        <select id="course" name="course" defaultValue={values.course || ""} className="field">
          <option value="">همه دوره‌ها</option>
          {courses.map((course) => (
            <option key={course.slug} value={course.slug}>
              {course.title}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="status" className="text-sm font-semibold text-foreground">
          وضعیت {itemLabel}
        </label>
        <select id="status" name="status" defaultValue={values.status || "all"} className="field">
          <option value="all">همه</option>
          <option value="draft">پیش‌نویس</option>
          <option value="in_review">در حال بازبینی</option>
          <option value="approved">تأییدشده</option>
          <option value="published">منتشرشده</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="md" variant="primary">
          اعمال فیلتر
        </Button>
        <ButtonLink href={basePath} variant="ghost" size="md">
          پاک‌کردن
        </ButtonLink>
      </div>
    </form>
  );
}
