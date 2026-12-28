import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import { getOwnLearningProfile } from "@/server/services/learning-profile";
import { OnboardingWizard } from "./onboarding-wizard";

export const metadata: Metadata = {
  title: "پروفایل یادگیری",
  description: "سطح، اهداف و علایق یادگیری‌ات را مشخص کن تا کدنوا مسیر درست را پیشنهاد بدهد.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/onboarding");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }
  const profile = await getOwnLearningProfile();
  return <OnboardingWizard initial={profile} />;
}
