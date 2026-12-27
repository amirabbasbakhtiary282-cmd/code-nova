import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Input } from "@/components/ui/input";

export interface UserFilterValues {
  q: string;
  role: string;
  from: string;
  to: string;
  sort: string;
}

/**
 * Plain GET form: filters are part of the URL, so they survive reloads, can be
 * shared, and work without client JavaScript. The server validates every value
 * (see parseAdminUserListQuery); nothing here is trusted.
 */
export function UserFilters({ values }: { values: UserFilterValues }) {
  return (
    <form method="get" action="/admin/users" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] xl:items-end">
      <Input
        name="q"
        type="search"
        label="جست‌وجو (نام، ایمیل یا شناسه)"
        placeholder="مثلاً ali@example.com یا ۴۲"
        defaultValue={values.q}
        maxLength={100}
        autoComplete="off"
      />
      <div className="flex flex-col gap-2">
        <label htmlFor="role" className="text-sm font-semibold text-foreground">
          نقش
        </label>
        <select id="role" name="role" defaultValue={values.role} className="field">
          <option value="">همه نقش‌ها</option>
          <option value="learner">زبان‌آموز</option>
          <option value="mentor">مربی</option>
          <option value="admin">مدیر</option>
        </select>
      </div>
      <Input name="from" type="date" label="عضویت از تاریخ" defaultValue={values.from} dir="ltr" />
      <Input name="to" type="date" label="عضویت تا تاریخ" defaultValue={values.to} dir="ltr" />
      <div className="flex flex-col gap-2">
        <label htmlFor="sort" className="text-sm font-semibold text-foreground">
          ترتیب
        </label>
        <select id="sort" name="sort" defaultValue={values.sort || "newest"} className="field">
          <option value="newest">جدیدترین عضویت</option>
          <option value="oldest">قدیمی‌ترین عضویت</option>
          <option value="name">نام (الفبایی)</option>
          <option value="email">ایمیل (الفبایی)</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="md" variant="primary">
          اعمال فیلتر
        </Button>
        <ButtonLink href="/admin/users" variant="ghost" size="md">
          پاک‌کردن
        </ButtonLink>
      </div>
    </form>
  );
}

