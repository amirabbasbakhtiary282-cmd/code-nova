"use server";

// Server Actions for the learning-profile onboarding flow. Every action
// re-derives the caller from the verified session (+ DB account check); the
// actor never comes from the form. Validation happens server-side in
// parseOnboardingInput — the client is a convenience, not a gate.
import { revalidatePath } from "next/cache";
import {
  LearningProfileError,
  deleteOwnLearningProfile,
  saveOwnLearningProfile,
  scorePlacement,
  skipOwnOnboarding,
} from "@/server/services/learning-profile";
import { PLACEMENT_QUESTIONS } from "@/lib/learning-shared";

export interface OnboardingActionState {
  status: "idle" | "success" | "error";
  message: string;
}
export const IDLE_ONBOARDING_STATE: OnboardingActionState = { status: "idle", message: "" };

function toState(error: unknown): OnboardingActionState {
  if (error instanceof LearningProfileError) {
    return { status: "error", message: error.message };
  }
  console.error("[onboarding] action failed", error instanceof Error ? error.name : "unknown");
  return { status: "error", message: "خطایی رخ داد؛ دوباره تلاش کنید." };
}

export interface PlacementResultState {
  status: "idle" | "error";
  message: string;
  correct: number;
  total: number;
  level: "beginner" | "intermediate" | "advanced" | null;
}
export const IDLE_PLACEMENT_STATE: PlacementResultState = { status: "idle", message: "", correct: 0, total: 0, level: null };

/** Scores the placement answers server-side (the client never sees answer keys). */
export async function scorePlacementAction(_prev: PlacementResultState, formData: FormData): Promise<PlacementResultState> {
  void _prev;
  const answers: Record<string, number> = {};
  for (const question of PLACEMENT_QUESTIONS) {
    const raw = formData.get(`q_${question.id}`);
    if (raw !== null && raw !== "") {
      const picked = Number(raw);
      if (Number.isInteger(picked) && picked >= 0 && picked <= 3) answers[question.id] = picked;
    }
  }
  try {
    const result = scorePlacement(answers);
    return { status: "idle", message: "", correct: result.correct, total: result.total, level: result.level };
  } catch {
    return { status: "error", message: "امتیازدهی انجام نشد؛ دوباره تلاش کنید.", correct: 0, total: 0, level: null };
  }
}

/** Final submit — validates everything again server-side and marks onboarding completed. */
export async function saveOnboardingAction(_prev: OnboardingActionState, formData: FormData): Promise<OnboardingActionState> {
  try {
    await saveOwnLearningProfile({
      selfLevel: String(formData.get("selfLevel") ?? "unknown"),
      placementLevel: formData.get("placementLevel") ? String(formData.get("placementLevel")) : null,
      confirmedLevel: String(formData.get("confirmedLevel") ?? ""),
      goals: formData.getAll("goals").map(String),
      interests: formData.getAll("interests").map(String),
      weeklyMinutes: formData.get("weeklyMinutes") ? String(formData.get("weeklyMinutes")) : null,
      activePath: formData.get("activePath") ? String(formData.get("activePath")) : null,
    });
    revalidatePath("/onboarding");
    revalidatePath("/path");
    revalidatePath("/dashboard");
    revalidatePath("/profile");
    return { status: "success", message: "پروفایل یادگیری ذخیره شد. گام بعدی‌ات آماده است." };
  } catch (error) {
    return toState(error);
  }
}

export async function skipOnboardingAction(): Promise<{ status: "success" | "error"; message: string }> {
  try {
    await skipOwnOnboarding();
    revalidatePath("/dashboard");
    revalidatePath("/onboarding");
    return { status: "success", message: "باشه؛ بعداً از داشبورد یا پروفایل سراغش بیا." };
  } catch (error) {
    return toState(error) as { status: "error"; message: string };
  }
}

export async function deleteLearningProfileAction(): Promise<{ status: "success" | "error"; message: string }> {
  try {
    await deleteOwnLearningProfile();
    revalidatePath("/dashboard");
    revalidatePath("/onboarding");
    revalidatePath("/path");
    revalidatePath("/profile");
    return { status: "success", message: "پروفایل یادگیری و اطلاعات آن برای همیشه حذف شد." };
  } catch (error) {
    return toState(error) as { status: "error"; message: string };
  }
}
