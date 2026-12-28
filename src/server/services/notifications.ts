// Notification preferences + web-push subscription service.
//
// Model: per-user, per-category toggles (blog | social | system) for in-app
// and push delivery. The `security` category is deliberately absent — it can
// never be opted out of and has no storable row. Push is opt-in per category
// and additionally requires an active browser subscription; delivery is
// best-effort and goes silent without VAPID keys (see src/lib/push.ts).
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import { isPushConfigured, getVapidPublicKey } from "@/lib/push";

export class NotificationsError extends Error {
  constructor(public readonly code: "unauthenticated" | "invalid_input" | "unavailable", message: string) {
    super(message);
    this.name = "NotificationsError";
  }
}

/** Categories a user may toggle. Security is locked on by design. */
export const NOTIFICATION_CATEGORIES = [
  { key: "blog", label: "وبلاگ نووا", description: "لایک، کامنت، پاسخ و وضعیت مقاله‌های تو" },
  { key: "social", label: "تعاملات اجتماعی", description: "دنبال‌کننده‌ها و دنبال‌شونده‌ها" },
  { key: "system", label: "اعلان‌های سیستمی", description: "اعلام‌ها و پیام‌های عمومی کدنوا" },
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]["key"];

const CATEGORY_KEYS = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.key));

async function requireAccount() {
  const access = await getActiveAccount();
  if (access.status !== "active") {
    throw new NotificationsError("unauthenticated", access.status === "disabled" ? "حساب شما غیرفعال شده است." : "برای این کار باید وارد شوید.");
  }
  return access.account;
}

export interface NotificationPreferenceView {
  category: string;
  label: string;
  description: string;
  inAppEnabled: boolean;
  pushEnabled: boolean;
}

/** Full preference view with defaults filled in (missing rows = in-app on, push off). */
export async function getOwnNotificationPreferences(): Promise<NotificationPreferenceView[]> {
  const account = await requireAccount();
  const stored = await getRepositories().learning.listNotificationPreferences(account.id);
  const byCategory = new Map(stored.map((row) => [row.category, row]));
  return NOTIFICATION_CATEGORIES.map(({ key, label, description }) => {
    const row = byCategory.get(key);
    return {
      category: key,
      label,
      description,
      inAppEnabled: row?.inAppEnabled ?? true,
      pushEnabled: row?.pushEnabled ?? false,
    };
  });
}

export async function setNotificationPreference(category: string, patch: { inAppEnabled?: boolean; pushEnabled?: boolean }) {
  const account = await requireAccount();
  if (!CATEGORY_KEYS.has(category)) {
    throw new NotificationsError("invalid_input", "این دسته‌ی اعلان قابل تنظیم نیست.");
  }
  // Enabling push requires at least one browser subscription for this account.
  if (patch.pushEnabled === true) {
    const subs = await getRepositories().learning.listPushSubscriptions(account.id);
    if (subs.length === 0) {
      throw new NotificationsError("invalid_input", "ابتدا اعلان مرورگر را فعال کنید.");
    }
  }
  return getRepositories().learning.setNotificationPreference(account.id, category, patch);
}

export interface PushStatus {
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
  anyPushEnabled: boolean;
}

/** What the UI needs to render the push section honestly. */
export async function getPushStatus(): Promise<PushStatus> {
  const account = await requireAccount();
  const [subs, prefs] = await Promise.all([
    getRepositories().learning.listPushSubscriptions(account.id),
    getRepositories().learning.listNotificationPreferences(account.id),
  ]);
  return {
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
    subscriptionCount: subs.length,
    anyPushEnabled: prefs.some((pref) => pref.pushEnabled),
  };
}

const ENDPOINT_RE = /^https:\/\/[^\s]{8,500}$/;

export async function subscribeToPush(input: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null }) {
  const account = await requireAccount();
  const endpoint = input.endpoint?.trim();
  const p256dh = input.p256dh?.trim();
  const auth = input.auth?.trim();
  if (!endpoint || !ENDPOINT_RE.test(endpoint)) {
    throw new NotificationsError("invalid_input", "آدرس اشتراک نامعتبر است.");
  }
  if (!p256dh || p256dh.length > 256 || !/^[A-Za-z0-9\-_+/=]+$/.test(p256dh)) {
    throw new NotificationsError("invalid_input", "کلید p256dh نامعتبر است.");
  }
  if (!auth || auth.length > 256 || !/^[A-Za-z0-9\-_+/=]+$/.test(auth)) {
    throw new NotificationsError("invalid_input", "کلید auth نامعتبر است.");
  }
  await getRepositories().learning.upsertPushSubscription({
    userId: account.id,
    endpoint,
    p256dh,
    auth,
    userAgent: typeof input.userAgent === "string" ? input.userAgent.slice(0, 300) : null,
  });
  // Subscribing implies wanting push: enable it for all toggleable categories.
  await Promise.all(
    NOTIFICATION_CATEGORIES.map(({ key }) =>
      getRepositories().learning.setNotificationPreference(account.id, key, { pushEnabled: true }),
    ),
  );
  return { ok: true };
}

export async function unsubscribeFromPush(endpoint: string) {
  const account = await requireAccount();
  if (!endpoint || !ENDPOINT_RE.test(endpoint)) {
    throw new NotificationsError("invalid_input", "آدرس اشتراک نامعتبر است.");
  }
  const removed = await getRepositories().learning.removePushSubscription(account.id, endpoint);
  // When the last subscription is gone, push can no longer arrive — turn it off everywhere.
  const remaining = await getRepositories().learning.listPushSubscriptions(account.id);
  if (remaining.length === 0) {
    await Promise.all(
      NOTIFICATION_CATEGORIES.map(({ key }) =>
        getRepositories().learning.setNotificationPreference(account.id, key, { pushEnabled: false }),
      ),
    );
  }
  return { ok: true, removed };
}
