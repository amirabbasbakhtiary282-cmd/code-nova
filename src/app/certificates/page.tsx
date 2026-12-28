import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import { listCompletedCourses, listMyCertificates } from "@/server/services/projects";
import { CertificatesClient } from "./certificates-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "گواهی‌نامه‌های من | کدنوا",
  description: "گواهی‌های داخلی CodeNova برای دوره‌های تکمیل‌شده، با کد تأیید عمومی و QR.",
};

export default async function CertificatesPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/certificates");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }

  const [certificates, completedCourses] = await Promise.all([
    listMyCertificates(access.account.id).catch(() => []),
    listCompletedCourses(access.account.id).catch(() => []),
  ]);

  return (
    <main className="page-container">
      <h1 className="page-title">گواهی‌نامه‌های من</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
        گواهی فقط وقتی صادر می‌شود که همهٔ درس‌های دوره را واقعاً کامل کرده باشی. هر گواهی کد تأیید
        یکتا و QR دارد تا هر کسی اصالتش را در صفحهٔ عمومی تأیید بررسی کند.
      </p>
      <CertificatesClient initialCertificates={certificates} completedCourses={completedCourses} />
    </main>
  );
}
