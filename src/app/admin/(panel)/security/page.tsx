import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "امنیت — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminSecurityPage() {
  return (
    <AdminPlaceholder
      title="امنیت"
      description="مدیریت نشست‌ها، رویدادهای امنیتی و سیاست‌های دسترسی در مرحله اول پیاده‌سازی نشده است. تعداد واقعی رویدادهای ثبت‌شده در داشبورد قابل مشاهده است."
      nextStep="افزودن نمایش رویدادهای audit_logs و نشست‌های فعال، با کنترل دسترسی بر اساس مجوز امنیتی جداگانه."
    />
  );
}
