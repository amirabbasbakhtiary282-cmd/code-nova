import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import DashboardClient from "./dashboard-client";

// The edge proxy only proves "someone is signed in"; this page proves the
// account still exists and is enabled before rendering any member content.
// Disabled accounts get a static notice instead of the client bundle's data.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/dashboard");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }
  return <DashboardClient />;
}
