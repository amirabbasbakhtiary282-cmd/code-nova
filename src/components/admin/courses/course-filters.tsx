import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Input } from "@/components/ui/input";

export interface CourseFilterValues {
  q: string;
  status: string;
  sort: string;
}

/**
 * Plain GET form: filters live in the URL, survive reloads and work without
 * client JavaScript. The server validates every value (parseAdminCourseListQuery).
 */
export function CourseFilters({ values }: { values: CourseFilterValues }) {
  return (
    <form method="get" action="/admin/courses" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_auto] lg:items-end">
      <Input
        name="q"
        type="search"
        label="جست‌وجو (عنوان یا شناسه دوره)"
        placeholder="مثلاً پایتون یا react"
        defaultValue={values.q}
        maxLength={100}
        autoComplete="off"
      />
      <div className="flex flex-col gap-2">
        <label htmlFor="status" className="text-sm font-semibold text-foreground">
          وضعیت انتشار
        </label>
        <select id="status" name="status" defaultValue={values.status || "all"} className="field">
          <option value="all">همه دوره‌ها</option>
          <option value="published">منتشرشده</option>
          <option value="draft">پیش‌نویس</option>
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="sort" className="text-sm font-semibold text-foreground">
          ترتیب
        </label>
        <select id="sort" name="sort" defaultValue={values.sort || "order"} className="field">
          <option value="order">ترتیب نمایش (پیش‌فرض)</option>
          <option value="newest">جدیدترین ساخت</option>
          <option value="oldest">قدیمی‌ترین ساخت</option>
          <option value="title">عنوان (الفبایی)</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="md" variant="primary">
          اعمال فیلتر
        </Button>
        <ButtonLink href="/admin/courses" variant="ghost" size="md">
          پاک‌کردن
        </ButtonLink>
      </div>
    </form>
  );
}
