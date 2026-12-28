import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { ConfirmAction } from "@/components/admin/users/confirm-action";
import { formatJoinDate, RoleBadges, StatusBadge } from "@/components/admin/users/user-badges";
import { changeAccountStatusAction, changeUserRoleAction } from "../actions";
import { ASSIGNABLE_ROLES, type AssignableRole } from "@/server/authz/user-management";
import { can } from "@/server/authz/permissions";
import { requireAdminPermission } from "@/server/authz/session";
import { AdminInputError, getAdminUser, ROLE_LABELS } from "@/server/services/admin-users";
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
  const isDisabled = user.disabledAt !== null;
  /** Which assignable roles this account holds, for the toggle list below. */
  const heldRoles = new Set(user.roles);
  // Only a super_admin may change the `admin` role; the service enforces this
  // too — the UI merely reflects it.
  const actorIsSuperAdmin = can(actor.roles, "admin:roles:manage");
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
          description="جزئیات حساب و مدیریت نقش‌ها. هر تغییر، تأیید می‌خواهد و در گزارش عملیات ثبت می‌شود."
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
                <dt className="text-xs font-semibold text-muted-foreground">نقش‌ها</dt>
                <dd className="mt-1"><RoleBadges roles={user.roles} /></dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">وضعیت حساب</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge disabledAt={user.disabledAt} />
                  {isDisabled ? (
                    <span className="text-xs text-muted-foreground">
                      از تاریخ {formatJoinDate(user.disabledAt as Date)} غیرفعال شده است.
                    </span>
                  ) : null}
                </dd>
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
              {ASSIGNABLE_ROLES.map((role: AssignableRole) => {
                const holds = heldRoles.has(role);
                const label = ROLE_LABELS[role];
                const isAdminRole = role === "admin";
                const denyBecauseSelfAdmin = isSelf && holds && isAdminRole;
                const denyBecauseNotSuperAdmin = isAdminRole && !actorIsSuperAdmin;
                return (
                  <ConfirmAction
                    key={role}
                    action={changeUserRoleAction}
                    fields={{ userId: String(user.id), role, operation: holds ? "revoke" : "grant" }}
                    triggerLabel={holds ? `گرفتن نقش ${label}` : `افزودن نقش ${label}`}
                    title={holds ? `گرفتن نقش ${label}` : `افزودن نقش ${label}`}
                    description={
                      holds
                        ? `نقش ${label} از «${user.name}» گرفته می‌شود.${isAdminRole ? " کاربر دسترسی به پنل مدیریت را از دست می‌دهد و آخرین مدیر سیستم قابل تغییر نیست." : ""}`
                        : `نقش ${label} به «${user.name}» داده می‌شود.${isAdminRole ? " با این نقش به کل پنل مدیریت دسترسی خواهد داشت." : ""}`
                    }
                    confirmLabel={holds ? "تأیید و گرفتن نقش" : "تأیید و افزودن نقش"}
                    danger={holds && isAdminRole}
                    disabledReason={
                      denyBecauseNotSuperAdmin
                        ? "تغییر نقش «مدیر» فقط برای مدیر ارشد مجاز است."
                        : denyBecauseSelfAdmin
                          ? selfReason
                          : undefined
                    }
                  />
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>وضعیت حساب</CardTitle>
              <CardBody className="mt-1">
                غیرفعال‌سازی جلوی ورود و استفاده از تمام امکانات حساب را می‌گیرد؛ نشست‌های فعال بلافاصله از کار می‌افتند و رمز عبور حفظ می‌شود. حساب دوباره قابل فعال‌سازی است. حذف دائمی حساب در این مرحله انجام نمی‌شود.
              </CardBody>
            </CardHeader>
            <div className="flex flex-col gap-5">
              <ConfirmAction
                action={changeAccountStatusAction}
                fields={{ userId: String(user.id), operation: isDisabled ? "enable" : "disable" }}
                triggerLabel={isDisabled ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب"}
                title={isDisabled ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب"}
                description={
                  isDisabled
                    ? `حساب «${user.name}» دوباره فعال می‌شود و کاربر می‌تواند وارد شود.`
                    : `حساب «${user.name}» غیرفعال می‌شود: ورود ممکن نیست و نشست‌های فعال از کار می‌افتند. آخرین مدیر فعال سیستم قابل غیرفعال‌سازی نیست.`
                }
                confirmLabel={isDisabled ? "تأیید و فعال‌سازی" : "تأیید و غیرفعال‌سازی"}
                danger={!isDisabled}
                disabledReason={isSelf && !isDisabled ? selfReason : undefined}
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
