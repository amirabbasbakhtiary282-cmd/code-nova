import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "Nova Blog — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminBlogPage() {
  return (
    <AdminPlaceholder
      title="Nova Blog"
      description="مدیریت نوشته‌های Nova Blog در این مرحله خارج از محدوده کار است و پیاده‌سازی نشده است."
      nextStep="آینده: سیستم نوشته و انتشار Nova Blog (طبق نقشه راه، مورد ۷ و ۱۱)."
    />
  );
}
