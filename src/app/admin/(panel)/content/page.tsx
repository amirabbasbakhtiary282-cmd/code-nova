import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "محتوای آموزشی — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminContentPage() {
  return (
    <AdminPlaceholder
      title="محتوای آموزشی"
      description="مدیریت درس‌ها، تمرین‌ها و آزمون‌ها در مرحله اول پیاده‌سازی نشده است. آمار واقعی درس‌ها و تمرین‌ها در داشبورد قابل مشاهده است."
      nextStep="افزودن ویرایش درس/تمرین/آزمون با اعتبارسنجی سروری و بازبینی، بدون تغییر در منبع حقیقت محتوا."
    />
  );
}
