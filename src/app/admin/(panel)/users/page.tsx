import type { Metadata } from "next";
import { AdminPlaceholder } from "@/components/admin/admin-placeholder";

export const metadata: Metadata = {
  title: "کاربران — پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminUsersPage() {
  return (
    <AdminPlaceholder
      title="کاربران"
      description="مدیریت کاربران، جست‌وجو، وضعیت حساب و تعیین نقش در مرحله اول پیاده‌سازی نشده است."
      nextStep="افزودن فهرست کاربران با صفحه‌بندی، جست‌وجو و اقدامات حساب (با ثبت رویداد در audit_logs)؛ تغییر نقش از رابط عمومی ممنوع است و فقط از این مسیر و با ثبت حسابرسی انجام می‌شود."
    />
  );
}
