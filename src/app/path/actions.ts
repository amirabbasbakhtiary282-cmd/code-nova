"use server";

import { revalidatePath } from "next/cache";
import { LearningProfileError, setCourseSkipped, setActiveLearningPath } from "@/server/services/learning-profile";

export async function toggleSkipCourseAction(slug: string, skipped: boolean): Promise<{ ok: boolean; skippedCourseSlugs?: string[]; error?: string }> {
  try {
    const result = await setCourseSkipped(slug, skipped);
    revalidatePath("/path");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    if (error instanceof LearningProfileError) return { ok: false, error: error.message };
    console.error("[path] toggle skip failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "خطایی رخ داد؛ دوباره تلاش کنید." };
  }
}

export async function setActivePathAction(pathSlug: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const result = await setActiveLearningPath(pathSlug === "" ? null : pathSlug);
    revalidatePath("/path");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    if (error instanceof LearningProfileError) return { ok: false, error: error.message };
    console.error("[path] set active path failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "خطایی رخ داد؛ دوباره تلاش کنید." };
  }
}
