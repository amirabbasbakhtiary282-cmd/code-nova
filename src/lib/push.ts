// Web Push dispatch for the notification pipeline.
//
// Honest infrastructure status: every part of the pipeline is wired
// (service worker, subscription storage, per-category push preferences,
// VAPID key endpoint), but delivery is a no-op until BOTH VAPID keys are
// configured in the environment. Without keys nothing is sent — ever — and
// the UI reports the channel as unavailable instead of pretending it works.
//
// Dispatch is fire-and-forget from the notification write path: push is
// best-effort, unordered relative to the surrounding transaction, and can
// never fail a user action. Payloads carry only a title and an in-app path —
// never sensitive data, never emails.
import webpush from "web-push";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { and, eq } from "drizzle-orm";

export interface PushPayload {
  title: string;
  href: string;
}

export function isPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

/** The browser needs this public key to (un)subscribe. Null when push is off. */
export function getVapidPublicKey(): string | null {
  const key = process.env.VAPID_PUBLIC_KEY;
  return key && key.length > 20 ? key : null;
}

/**
 * Sends a background push to every subscription of a user whose category
 * preference allows it. `security` is not gated by push preferences — it is
 * always delivered when the user has at least one subscription.
 * Safe to call at any time: resolves silently on any failure.
 */
export async function dispatchPushToUser(userId: number, payload: PushPayload & { category?: string }): Promise<void> {
  if (!isPushConfigured()) return;
  const category = payload.category ?? "blog";
  try {
    const db = await getPgDb();

    if (category !== "security") {
      const pref = await db
        .select({ enabled: schema.notificationPreferences.pushEnabled })
        .from(schema.notificationPreferences)
        .where(and(eq(schema.notificationPreferences.userId, userId), eq(schema.notificationPreferences.category, category)))
        .limit(1);
      if (pref.length > 0 && !pref[0].enabled) return; // default: push off until the user opts in
      if (pref.length === 0) return;
    }

    const subscriptions = await db
      .select()
      .from(schema.pushSubscriptions)
      .where(eq(schema.pushSubscriptions.userId, userId));
    if (subscriptions.length === 0) return;

    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT ?? "mailto:admin@localhost",
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify({ title: payload.title, href: payload.href }),
            { TTL: 60 * 60 * 24 },
          );
        } catch (error) {
          // 404/410 = subscription gone (browser cleared) → prune it.
          const status = (error as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, sub.endpoint));
          }
        }
      }),
    );
  } catch (error) {
    console.warn("[push] dispatch failed", error instanceof Error ? error.message : "unknown");
  }
}
