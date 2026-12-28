"use server";

import { revalidatePath } from "next/cache";
import { markNotificationsRead } from "@/server/services/blog";
import { setNotificationPreference, subscribeToPush, unsubscribeFromPush, NotificationsError } from "@/server/services/notifications";

export async function markNotificationReadAction(ids: string[]): Promise<{ ok: boolean; count?: number; error?: string }> {
  try {
    const count = await markNotificationsRead(ids);
    return { ok: true, count };
  } catch (error) {
    console.error("[notifications] mark read failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "خطا در ثبت وضعیت خوانده‌شده." };
  }
}

export interface PreferenceActionResult {
  ok: boolean;
  error?: string;
}

export async function setNotificationPreferenceAction(category: string, patch: { inAppEnabled?: boolean; pushEnabled?: boolean }): Promise<PreferenceActionResult> {
  try {
    await setNotificationPreference(category, patch);
    revalidatePath("/notifications");
    return { ok: true };
  } catch (error) {
    if (error instanceof NotificationsError) return { ok: false, error: error.message };
    console.error("[notifications] set preference failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "خطا در ذخیره‌ی تنظیمات." };
  }
}

export async function subscribePushAction(input: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null }): Promise<PreferenceActionResult> {
  try {
    await subscribeToPush(input);
    revalidatePath("/notifications");
    return { ok: true };
  } catch (error) {
    if (error instanceof NotificationsError) return { ok: false, error: error.message };
    console.error("[notifications] subscribe failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "فعال‌سازی اعلان مرورگر انجام نشد." };
  }
}

export async function unsubscribePushAction(endpoint: string): Promise<PreferenceActionResult> {
  try {
    await unsubscribeFromPush(endpoint);
    revalidatePath("/notifications");
    return { ok: true };
  } catch (error) {
    if (error instanceof NotificationsError) return { ok: false, error: error.message };
    console.error("[notifications] unsubscribe failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "غیرفعال‌سازی انجام نشد." };
  }
}
