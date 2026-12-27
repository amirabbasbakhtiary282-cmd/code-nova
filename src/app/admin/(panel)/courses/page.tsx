import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "دوره‌ها — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminCoursesPage() {
  return (
    <AdminPlaceholder
      title="دوره‌ها"
      description="مدیریت دوره‌ها (ایجاد، ویرایش، انتشار/پیش‌نویس) در مرحله اول پیاده‌سازی نشده است. آمار واقعی دوره‌ها در داشبورد قابل مشاهده است."
      nextStep="افزودن CRUD دوره‌ها با منبع حقیقت src/content و همگام‌سازی با دیتابیس، همراه با کنترل انتشار و ثبت رویداد."
    />
  );
}
