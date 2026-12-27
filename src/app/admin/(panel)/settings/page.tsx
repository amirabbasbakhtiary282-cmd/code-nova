import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "تنظیمات — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminSettingsPage() {
  return (
    <AdminPlaceholder
      title="تنظیمات"
      description="تنظیمات پنل مدیریت در مرحله اول پیاده‌سازی نشده است و هیچ تنظیماتی در این صفحه تغییر نمی‌کند."
      nextStep="افزودن تنظیمات تعریف‌شده در کد/دیتابیس با کنترل دسترسی و ثبت تغییرات."
    />
  );
}
