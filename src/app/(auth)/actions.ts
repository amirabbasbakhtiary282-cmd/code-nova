"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { auth, signIn, signOut } from "@/auth";
import {
  changePassword,
  PasswordChangeError,
  registerUser,
  RegistrationError,
} from "@/server/services/auth-service";
import { safeCallbackPath } from "@/lib/redirects";
import { checkRateLimit, clientIpFromHeaders, loginRateLimit, registerRateLimit } from "@/lib/rate-limit";

const RATE_LIMITED_MESSAGE = "تعداد تلاش‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کن.";

/** Shares buckets with the REST entry points (see src/lib/rate-limit.ts). */
async function rateLimited(kind: "register" | "login"): Promise<boolean> {
  const { limit, windowMs } = kind === "register" ? registerRateLimit() : loginRateLimit();
  const ip = clientIpFromHeaders(await headers());
  return !checkRateLimit(`${kind}:${ip}`, limit, windowMs).ok;
}

export interface AuthFormState {
  error?: string;
}

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (await rateLimited("login")) {
    return { error: RATE_LIMITED_MESSAGE };
  }

  // «نام کاربری یا ایمیل» — resolution (username vs email) and the bcrypt
  // check happen server-side; a wrong pair always yields the same message.
  const identifier = String(formData.get("identifier") ?? formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = safeCallbackPath(String(formData.get("callbackUrl") ?? "/dashboard"));

  if (!identifier || !password) {
    return { error: "نام کاربری یا ایمیل و رمز عبور الزامی است." };
  }

  try {
    await signIn("credentials", { identifier, password, redirectTo: callbackUrl });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "نام کاربری یا ایمیل یا رمز عبور اشتباه است." };
    }
    // Successful signIn throws a redirect — it must propagate.
    throw error;
  }
  return {};
}

export async function registerAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (await rateLimited("register")) {
    return { error: RATE_LIMITED_MESSAGE };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  try {
    await registerUser({ name, email, password });
  } catch (error) {
    if (error instanceof RegistrationError) {
      return { error: error.message };
    }
    console.error("[registerAction] unexpected error:", error);
    return { error: "خطای سرور در ثبت‌نام. دوباره تلاش کن." };
  }

  // Auto-login after successful registration.
  try {
    await signIn("credentials", { email, password, redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "ثبت‌نام موفق بود؛ اکنون وارد شو." };
    }
    throw error;
  }
  return {};
}

/**
 * Password change for the signed-in user (the forced first login of the
 * provisioned Super Admin lands here). The current password is verified
 * server-side with bcrypt; on success the session is ended so the next
 * sign-in issues a JWT without the mustChangePassword flag, and the login
 * page confirms the change.
 */
export async function changePasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const session = await auth();
  const userId = Number(session?.user?.id);
  if (!session?.user || !Number.isInteger(userId) || userId <= 0) {
    return { error: "ابتدا وارد شو." };
  }
  if (await rateLimited("login")) {
    return { error: RATE_LIMITED_MESSAGE };
  }

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { error: "همه فیلدها الزامی هستند." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "تکرار رمز عبور جدید یکسان نیست." };
  }

  try {
    await changePassword(userId, currentPassword, newPassword);
  } catch (error) {
    if (error instanceof PasswordChangeError) {
      return { error: error.message };
    }
    console.error("[changePasswordAction] unexpected error:", error);
    return { error: "خطا در تغییر رمز عبور. دوباره تلاش کن." };
  }

  // Throws a redirect to the login page — it must propagate.
  await signOut({ redirectTo: "/login?passwordChanged=1" });
  return {};
}
