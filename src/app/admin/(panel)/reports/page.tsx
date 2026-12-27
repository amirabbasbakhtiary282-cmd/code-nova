import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "گزارش‌ها — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminReportsPage() {
  return (
    <AdminPlaceholder
      title="گزارش‌ها"
      description="گزارش‌گیری پیشرفته (نمودارها، خروجی، روندها) در مرحله اول پیاده‌سازی نشده است. آمار پایه در داشبورد موجود است."
      nextStep="افزودن گزارش‌های واقعی مبتنی بر کوئری‌های دقیق دیتابیس، با تاریخچه و بدون نمونه داده ساختگی."
    />
  );
}
