"use server";

// Server Action for site settings.
//  - every call starts with requireAdminPermission("admin:settings:manage"):
//    the super_admin role only; a forged request is refused before input is read;
//  - the actor id comes from the verified session, never from the form;
//  - the unknown-key rejection, value parsing, the atomic write and its
//    audit_logs row all live in the service/repository layers;
//  - Next.js Server Actions POST only + Origin/host check = CSRF protection;
//  - on success the SETTINGS_TAG cache (public banner/registration flag) is
//    expired with updateTag, so visitors see the change immediately.
import { revalidatePath, updateTag } from "next/cache";
import {
  ForbiddenError,
  requireAdminPermission,
  UnauthenticatedError,
} from "@/server/authz/session";
import { updateSiteSettings, SETTINGS_TAG } from "@/server/services/settings";
import { getRepositories } from "@/server/repositories";
import type { AdminActionState } from "@/components/admin/action-state";

const SETTING_KEYS = new Set(["site.registration.open", "site.announcement.banner"]);

export async function updateSettingAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  let actor;
  try {
    actor = await requireAdminPermission("admin:settings:manage");
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return { status: "error", message: "نشست شما معتبر نیست؛ دوباره وارد شوید." };
    }
    if (error instanceof ForbiddenError) {
      if (error.userId !== null) {
        await getRepositories()
          .audit.log(error.userId, "admin.access.denied", { operation: "admin.settings.update" })
          .catch(() => undefined);
      }
      return { status: "error", message: "تغییر تنظیمات فقط برای مدیر ارشد مجاز است." };
    }
    throw error;
  }

  const key = String(formData.get("key") ?? "");
  if (!SETTING_KEYS.has(key)) {
    return { status: "error", message: "تنظیم ناشناخته است." };
  }

  const input: Record<string, unknown> = {};
  if (key === "site.registration.open") {
    input[key] = formData.get("enabled") === "on";
  } else {
    input[key] = String(formData.get("text") ?? "");
  }

  const outcome = await updateSiteSettings(actor, input);
  if (!outcome.ok) {
    return { status: "error", message: outcome.message };
  }

  updateTag(SETTINGS_TAG);
  revalidatePath("/admin/settings");
  return { status: "success", message: outcome.message };
}
