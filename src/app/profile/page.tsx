import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import ProfileClient from "./profile-client";
import { isNovaVerseEnabled } from "@/features/novaverse/config";

// Same boundary as /dashboard: the proxy admits any session, this page
// confirms the account is enabled before rendering member-only content.
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/profile");
  }
  if (access.status === "disabled") {
    return <DisabledAccountNotice />;
  }
  return <ProfileClient novaVerseEnabled={isNovaVerseEnabled()} />;
}
