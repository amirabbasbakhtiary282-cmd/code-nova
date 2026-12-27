import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { ConfirmAction } from "@/components/admin/users/confirm-action";
import { formatJoinDate, RoleBadges, StatusBadge } from "@/components/admin/users/user-badges";
import { changeUserRoleAction, changeUserStatusAction } from "../actions";
import { requireAdminPermission } from "@/server/authz/session";
import { AdminInputError, getAdminUser } from "@/server/services/admin-users";
import { RepositoryUnsupportedError } from "@/server/repositories";

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireAdminPermission("admin:users:view");

  let user;
  try {
    user = await getAdminUser(actor, id);
  } catch (error) {
    if (error instanceof AdminInputError) notFound();
    if (error instanceof RepositoryUnsupportedError) {
      return (
        <Alert variant="error" role="alert">
          {error.message}
        </Alert>
      );
    }
    throw error;
  }
  if (!user) notFound();

  const isSelf = user.id === actor.userId;
  const holdsMentor = user.roles.includes("mentor");
  const holdsAdmin = user.roles.includes("admin");
  const isDisabled = user.disabledAt !== null;
  const selfReason = "این عملیات روی حساب خودتان مجاز نیست؛ برای جلوگیری از قفل‌شدن حساب، از مدیر دیگری بخواهید.";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link href="/admin/users" className="text-sm font-semibold text-primary hover:underline">
          ← بازگشت به فهرست کاربران
        </Link>
        <PageIntro
          eyebrow={`کاربر شماره ${user.id}`}
          title={user.name}
          description="جزئیات حساب و مدیریت نقش‌ها و وضعیت. هر تغییر، تأیید می‌خواهد و در گزارش عملیات ثبت می‌شود."
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader>
            <CardTitle>اطلاعات حساب</CardTitle>
          </CardHeader>
          <CardBody>
            <dl className="grid gap-4 text-sm">
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">ایمیل</dt>
                <dd className="mt-1 break-all font-semibold text-foreground" dir="ltr">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">تاریخ عضویت</dt>
                <dd className="mt-1 text-foreground">{formatJoinDate(user.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">وضعیت حساب</dt>
                <dd className="mt-1 flex flex-col items-start gap-2">
                  <StatusBadge disabled={isDisabled} />
                  {isDisabled ? (
                    <span className="text-xs text-muted-foreground">
                      از {formatJoinDate(user.disabledAt as Date)} غیرفعال است؛ ورود و نشست‌های فعلی معتبر نیستند.
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">نقش‌ها</dt>
                <dd className="mt-1"><RoleBadges roles={user.roles} /></dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>مدیریت نقش‌ها</CardTitle>
              <CardBody className="mt-1">
                نقش «زبان‌آموز» پایه هر حساب است و از این بخش تغییر نمی‌کند. نقش‌های بیشتر فقط در صورت وجود مجوز مشخص اضافه می‌شوند.
              </CardBody>
            </CardHeader>
            <div className="flex flex-col gap-5">
              <ConfirmAction
                action={changeUserRoleAction}
                fields={{ userId: String(user.id), role: "mentor", operation: holdsMentor ? "revoke" : "grant" }}
                triggerLabel={holdsMentor ? "گرفتن نقش مربی" : "افزودن نقش مربی"}
                title={holdsMentor ? "گرفتن نقش مربی" : "افزودن نقش مربی"}
                description={
                  holdsMentor
                    ? `نقش مربی از «${user.name}» گرفته می‌شود.`
                    : `نقش مربی به «${user.name}» داده می‌شود.`
                }
                confirmLabel={holdsMentor ? "تأیید و گرفتن نقش" : "تأیید و افزودن نقش"}
                disabledReason={isSelf ? selfReason : undefined}
              />
              <ConfirmAction
                action={changeUserRoleAction}
                fields={{ userId: String(user.id), role: "admin", operation: holdsAdmin ? "revoke" : "grant" }}
                triggerLabel={holdsAdmin ? "گرفتن نقش مدیر" : "افزودن نقش مدیر"}
                title={holdsAdmin ? "گرفتن نقش مدیر" : "افزودن نقش مدیر"}
                description={
                  holdsAdmin
                    ? `نقش مدیر از «${user.name}» گرفته می‌شود و دسترسی به پنل مدیریت را از دست می‌دهد. آخرین مدیر فعال قابل تغییر نیست.`
                    : `نقش مدیر به «${user.name}» داده می‌شود و او به کل پنل مدیریت دسترسی خواهد داشت.`
                }
                confirmLabel={holdsAdmin ? "تأیید و گرفتن نقش" : "تأیید و افزودن نقش"}
                danger={holdsAdmin}
                disabledReason={isSelf && holdsAdmin ? selfReason : undefined}
              />
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>وضعیت حساب</CardTitle>
              <CardBody className="mt-1">
                حساب غیرفعال نمی‌تواند وارد شود و نشست‌های فعلی‌اش در درخواست بعدی بی‌اعتبار می‌شوند.
              </CardBody>
            </CardHeader>
            <ConfirmAction
              action={changeUserStatusAction}
              fields={{ userId: String(user.id), operation: isDisabled ? "enable" : "disable" }}
              triggerLabel={isDisabled ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب"}
              title={isDisabled ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب"}
              description={
                isDisabled
                  ? `حساب «${user.name}» دوباره فعال می‌شود.`
                  : `حساب «${user.name}» غیرفعال می‌شود؛ ورود ممنوع و نشست‌های فعلی بی‌اعتبار می‌شوند.`
              }
              confirmLabel={isDisabled ? "تأیید و فعال‌سازی" : "تأیید و غیرفعال‌سازی"}
              danger={!isDisabled}
              disabledReason={isSelf && !isDisabled ? selfReason : undefined}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
