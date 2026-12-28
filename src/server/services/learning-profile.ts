// Learning profile service — onboarding (optional, skippable), placement
// check and the user's goals/interests. Everything here is private: no other
// surface (admin included) may read these rows.
//
// The placement check is DETERMINISTIC — a fixed set of multiple-choice
// questions scored by exact match. It suggests a level; the learner always
// has the final word and can edit it later. It is not an exam, grants no
// badges and blocks nothing.
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import type { LearningProfileInput, LearningProfileRecord } from "@/server/repositories";
import {
  GOAL_OPTIONS,
  INTEREST_OPTIONS,
  LEARNING_LEVELS,
  LEARNING_PATH_KEYS,
  PLACEMENT_QUESTIONS,
  SELF_LEVELS,
  isGoalKey,
  isInterestKey,
  isLearningLevel,
  isSelfLevel,
  scorePlacementAnswers,
  type LearningLevel,
  type PlacementQuestion,
} from "@/lib/learning-shared";

// Re-export the client-safe shared vocabulary so existing server-side
// consumers (actions, tests) can keep importing from this module. The data
// itself lives in @/lib/learning-shared and is safe for client components.
export {
  GOAL_OPTIONS,
  INTEREST_OPTIONS,
  LEARNING_LEVELS,
  PLACEMENT_QUESTIONS,
  SELF_LEVELS,
  type LearningLevel,
  type PlacementQuestion,
};
export const scorePlacement = scorePlacementAnswers;

export class LearningProfileError extends Error {
  constructor(public readonly code: "unauthenticated" | "invalid_input" | "unavailable", message: string) {
    super(message);
    this.name = "LearningProfileError";
  }
}

/* --------------------------- validation --------------------------- */

export interface ParsedOnboardingInput extends LearningProfileInput {
  onboardingState: "completed" | "skipped";
}

export function parseOnboardingInput(raw: {
  selfLevel?: unknown;
  placementLevel?: unknown;
  confirmedLevel?: unknown;
  goals?: unknown;
  interests?: unknown;
  weeklyMinutes?: unknown;
  activePath?: unknown;
}): { ok: true; value: ParsedOnboardingInput } | { ok: false; error: string } {
  const selfLevel = typeof raw.selfLevel === "string" ? raw.selfLevel : "unknown";
  if (!isSelfLevel(selfLevel)) return { ok: false, error: "سطح خودارزیابی نامعتبر است." };

  const placementLevel = typeof raw.placementLevel === "string" && isLearningLevel(raw.placementLevel) ? raw.placementLevel : null;
  const confirmedLevel = typeof raw.confirmedLevel === "string" && isLearningLevel(raw.confirmedLevel) ? raw.confirmedLevel : null;
  if (!confirmedLevel) return { ok: false, error: "سطح تأییدشده را انتخاب کنید." };

  const goals = Array.isArray(raw.goals) ? Array.from(new Set(raw.goals.filter((g): g is string => typeof g === "string" && isGoalKey(g)))).slice(0, 6) : [];
  const interests = Array.isArray(raw.interests) ? Array.from(new Set(raw.interests.filter((i): i is string => typeof i === "string" && isInterestKey(i)))).slice(0, 6) : [];

  let weeklyMinutes: number | null = null;
  if (raw.weeklyMinutes !== null && raw.weeklyMinutes !== undefined && raw.weeklyMinutes !== "") {
    const parsed = typeof raw.weeklyMinutes === "string" ? Number(raw.weeklyMinutes) : raw.weeklyMinutes;
    if (typeof parsed !== "number" || !Number.isFinite(parsed)) return { ok: false, error: "زمان هفتگی نامعتبر است." };
    if (parsed < 15 || parsed > 10080) return { ok: false, error: "زمان هفتگی باید بین ۱۵ دقیقه و ۱۰۰۸۰ دقیقه (یک هفته) باشد." };
    weeklyMinutes = Math.round(parsed);
  }

  let activePath: string | null = null;
  if (typeof raw.activePath === "string" && raw.activePath.length > 0) {
    if (!LEARNING_PATH_KEYS.has(raw.activePath)) return { ok: false, error: "مسیر انتخابی شناخته‌شده نیست." };
    activePath = raw.activePath;
  }

  return {
    ok: true,
    value: { selfLevel, placementLevel, confirmedLevel, goals, interests, weeklyMinutes, activePath, onboardingState: "completed" },
  };
}

/* --------------------------- server actions API --------------------------- */

async function requireAccount() {
  const access = await getActiveAccount();
  if (access.status !== "active") {
    throw new LearningProfileError("unauthenticated", access.status === "disabled" ? "حساب شما غیرفعال شده است." : "برای این کار باید وارد شوید.");
  }
  return access.account;
}

export async function getOwnLearningProfile(): Promise<LearningProfileRecord | null> {
  const account = await requireAccount();
  return getRepositories().learning.getLearningProfile(account.id);
}

export async function saveOwnLearningProfile(raw: Parameters<typeof parseOnboardingInput>[0]): Promise<LearningProfileRecord> {
  const account = await requireAccount();
  const parsed = parseOnboardingInput(raw);
  if (!parsed.ok) throw new LearningProfileError("invalid_input", parsed.error);
  const { onboardingState: _ignored, ...input } = parsed.value; // upsert always marks onboarding completed
  return getRepositories().learning.upsertLearningProfile(account.id, input);
}

export async function skipOwnOnboarding(): Promise<void> {
  const account = await requireAccount();
  await getRepositories().learning.skipOnboarding(account.id);
}

/** «این دوره را بلدم» — adds/removes a course from the skip set. Slug must exist in the catalog. */
export async function setCourseSkipped(slug: string, skipped: boolean): Promise<{ ok: boolean; skippedCourseSlugs?: string[]; error?: string }> {
  const account = await requireAccount();
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/.test(slug)) return { ok: false, error: "شناسه‌ی دوره نامعتبر است." };
  const { getCatalogCourse } = await import("@/server/services/course-catalog");
  const course = await getCatalogCourse(slug);
  if (!course) return { ok: false, error: "این دوره پیدا نشد." };
  const current = (await getRepositories().learning.getLearningProfile(account.id))?.skippedCourseSlugs ?? [];
  const next = skipped ? Array.from(new Set([...current, slug])) : current.filter((item) => item !== slug);
  const saved = await getRepositories().learning.setSkippedCourses(account.id, next);
  return { ok: true, skippedCourseSlugs: saved };
}

/** Hard-deletes the learning profile (goals, interests, placement, skips, onboarding state). Progress is untouched. */
export async function deleteOwnLearningProfile(): Promise<boolean> {
  const account = await requireAccount();
  return getRepositories().learning.deleteLearningProfile(account.id);
}

/** «مسیر اصلی» را عوض می‌کند (یا با مقدار خالی → خودکار). */
export async function setActiveLearningPath(pathSlug: string | null): Promise<{ ok: boolean; error?: string }> {
  const account = await requireAccount();
  if (pathSlug !== null && !LEARNING_PATH_KEYS.has(pathSlug)) {
    return { ok: false, error: "مسیر انتخابی شناخته‌شده نیست." };
  }
  await getRepositories().learning.setActivePath(account.id, pathSlug);
  return { ok: true };
}

/** Banner helper for the dashboard: should we prompt the learner to onboard? */
export async function getOnboardingPromptState(userId: number): Promise<"prompt" | "hidden"> {
  try {
    const profile = await getRepositories().learning.getLearningProfile(userId);
    return profile && profile.onboardingState !== "pending" ? "hidden" : "prompt";
  } catch {
    return "hidden"; // never nag on error
  }
}
