import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageIntro } from "@/components/layout/page-intro";
import { SettingForm } from "@/components/admin/settings/setting-form";
import { requireAdminPermission } from "@/server/authz/session";
import { can } from "@/server/authz/permissions";
import { AdminPermissionError, getAdminSettings, type SettingsViewItem } from "@/server/services/settings";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "تنظیمات — پنل مدیریت",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Real, enforced site settings (stored in site_settings, audited on change).
 * Reads are open to staff with admin:settings:view; writes require
 * admin:settings:manage (super_admin) and are enforced in the Server Action
 * as well as in the service. No secrets belong in this table.
 */
export default async function AdminSettingsPage() {
  const actor = await requireAdminPermission("admin:settings:view");

  let items: SettingsViewItem[] | null = null;
  let errorMessage: string | null = null;
  try {
    items = await getAdminSettings(actor);
  } catch (error) {
    if (error instanceof AdminPermissionError) forbidden();
    console.error("[admin-settings] failed to load settings", error instanceof Error ? error.name : "unknown");
    errorMessage = "خواندن تنظیمات ممکن نشد. دوباره تلاش کنید.";
  }

  const canManage = can(actor.roles, "admin:settings:manage");

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        eyebrow="پنل مدیریت"
        title="تنظیمات سایت"
        description="این تنظیمات واقعی هستند و در دیتابیس ذخیره می‌شوند؛ هر تغییر با نام شما در گزارش عملیات (audit_logs) ثبت می‌شود. هرگز اطلاعات محرمانه (کلید API و مانند آن) اینجا وارد نکنید — این جدول رمزگذاری برنامه‌ای نمی‌شود."
      />

      {errorMessage ? (
        <Alert variant="error" role="alert">
          {errorMessage}
        </Alert>
      ) : null}

      {items?.map((item) => (
        <Card key={item.key}>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>{item.label}</CardTitle>
                <CardBody className="mt-1.5">{item.description}</CardBody>
              </div>
              <code dir="ltr" className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {item.key}
              </code>
            </div>
          </CardHeader>
          {item.updatedAt ? (
            <p className="text-[11px] text-muted-foreground">
              آخرین تغییر: {new Date(item.updatedAt).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" })}
              {item.updatedBy !== null ? <> · کاربر <span dir="ltr">#{item.updatedBy}</span></> : null}
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">از آخرین تغییر ثبت‌شده استفاده می‌کند (مقدار پیش‌فرض).</p>
          )}
          <SettingForm item={item} canManage={canManage} />
        </Card>
      ))}
    </div>
  );
}
