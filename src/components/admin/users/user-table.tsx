import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { AdminUserRow } from "@/server/repositories";
import { formatJoinDate, RoleBadges, StatusBadge } from "./user-badges";

/**
 * Users as a table on wide screens and as stacked cards on small ones. Both
 * are rendered from the same rows; the card view is hidden from md up.
 * Only the fields an admin needs to identify and manage an account are shown.
 */
export function UserTable({ users }: { users: AdminUserRow[] }) {
  return (
    <>
      <div className="flex flex-col gap-3 md:hidden">
        {users.map((user) => (
          <Card key={user.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-bold text-foreground">{user.name}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr">
                  {user.email}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RoleBadges roles={user.roles} />
              <StatusBadge disabledAt={user.disabledAt} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                شناسه <span dir="ltr" className="tabular-nums">{user.id}</span> · عضویت {formatJoinDate(user.createdAt)}
              </span>
              <Link href={`/admin/users/${user.id}`} className="font-semibold text-primary hover:underline">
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
              <th scope="col" className="px-4 py-3 text-start">شناسه</th>
              <th scope="col" className="px-4 py-3 text-start">نام</th>
              <th scope="col" className="px-4 py-3 text-start">ایمیل</th>
              <th scope="col" className="px-4 py-3 text-start">نقش‌ها</th>
              <th scope="col" className="px-4 py-3 text-start">وضعیت</th>
              <th scope="col" className="px-4 py-3 text-start">تاریخ عضویت</th>
              <th scope="col" className="px-4 py-3 text-start">
                <span className="sr-only">عملیات</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((user) => (
              <tr key={user.id} className="align-middle transition-colors hover:bg-surface-elevated/60">
                <td className="px-4 py-3 font-semibold tabular-nums text-muted-foreground" dir="ltr">{user.id}</td>
                <td className="max-w-[12rem] truncate px-4 py-3 font-semibold text-foreground">{user.name}</td>
                <td className="max-w-[16rem] truncate px-4 py-3 text-muted-foreground" dir="ltr">{user.email}</td>
                <td className="px-4 py-3"><RoleBadges roles={user.roles} /></td>
                <td className="px-4 py-3"><StatusBadge disabledAt={user.disabledAt} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatJoinDate(user.createdAt)}</td>
                <td className="px-4 py-3 text-end">
                  <Link
                    href={`/admin/users/${user.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                  >
                    جزئیات<span className="sr-only"> {user.name}</span>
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
