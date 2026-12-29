import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import { DisabledAccountNotice } from "@/components/auth/disabled-account-notice";
import DashboardClient from "./dashboard-client";
import { listPublicExercises } from "@/server/services/content-catalog";
import { getOnboardingPromptState } from "@/server/services/learning-profile";
import { buildLearningPathView } from "@/server/services/learning-paths";
import { isNovaVerseEnabled } from "@/features/novaverse/config";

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
  // Suggestions must only reference exercises learners can actually open:
  // the published-only projection (file fallback inside the projection).
  const exercises = await listPublicExercises();

  // Learning-path extras are best-effort: on any failure the dashboard renders
  // without them (never a broken page).
  let onboardingPrompt = false;
  let nextStep: { title: string; pathTitle: string; href: string; reason: string; completedLessons: number; totalLessons: number; percent: number } | null = null;
  try {
    onboardingPrompt = (await getOnboardingPromptState(access.account.id)) === "prompt";
    const view = await buildLearningPathView(access.account.id);
    const next = view.primaryPath?.nextNode;
    if (next) {
      nextStep = {
        title: next.title,
        pathTitle: view.primaryPath?.definition.title ?? "",
        href: `/courses/${next.slug}`,
        reason: next.reason,
        completedLessons: next.completedLessons,
        totalLessons: next.totalLessons,
        percent: next.percent,
      };
    }
  } catch (error) {
    console.error("[dashboard] learning-path extras unavailable", error instanceof Error ? error.name : "unknown");
  }

  return (
    <DashboardClient
      exercises={exercises}
      onboardingPrompt={onboardingPrompt}
      nextStep={nextStep}
      novaVerseEnabled={isNovaVerseEnabled()}
    />
  );
}
