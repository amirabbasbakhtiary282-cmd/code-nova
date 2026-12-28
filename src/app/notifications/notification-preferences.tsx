"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BellRing, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import {
  setNotificationPreferenceAction,
  subscribePushAction,
  unsubscribePushAction,
} from "./actions";
import type { NotificationPreferenceView, PushStatus } from "@/server/services/notifications";

function Toggle({ label, checked, disabled, onChange, describedBy }: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "border-primary bg-primary" : "border-border bg-surface-elevated"}`}
    >
      <span
        aria-hidden
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
        style={{ insetInlineStart: checked ? "2px" : "22px" }}
      />
      <span className="sr-only">{label}</span>
    </button>
  );
}

export function NotificationPreferences({ preferences, pushStatus }: { preferences: NotificationPreferenceView[]; pushStatus: PushStatus }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ variant: "error" | "success"; text: string } | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const update = (category: string, patch: { inAppEnabled?: boolean; pushEnabled?: boolean }) => {
    setMessage(null);
    startTransition(async () => {
      const result = await setNotificationPreferenceAction(category, patch);
      if (!result.ok) setMessage({ variant: "error", text: result.error ?? "خطا در ذخیره‌ی تنظیمات." });
      router.refresh();
    });
  };

  const toggleBrowserPush = async () => {
    setMessage(null);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setMessage({ variant: "error", text: "این مرورگر از اعلان‌های Push پشتیبانی نمی‌کند." });
      return;
    }
    if (!pushStatus.configured || !pushStatus.publicKey) {
      setMessage({ variant: "error", text: "اعلان مرورگر روی این سرور پیکربندی نشده (کلیدهای VAPID تنظیم نشده‌اند)؛ اعلان‌های درون‌برنامه‌ای همچنان کار می‌کنند." });
      return;
    }
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const existing = await registration.pushManager.getSubscription();
      if (existing && pushStatus.subscriptionCount > 0) {
        // already subscribed → turn it off
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        const result = await unsubscribePushAction(endpoint);
        if (!result.ok) setMessage({ variant: "error", text: result.error ?? "غیرفعال‌سازی انجام نشد." });
        setPushBusy(false);
        router.refresh();
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage({ variant: "error", text: "اجازه‌ی اعلان داده نشد؛ از تنظیمات مرورگر دوباره امتحان کنید." });
        setPushBusy(false);
        return;
      }
      const applicationServerKey = urlBase64ToUint8Array(pushStatus.publicKey);
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const json = subscription.toJSON();
      const result = await subscribePushAction({
        endpoint: subscription.endpoint,
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
        userAgent: navigator.userAgent.slice(0, 300),
      });
      if (!result.ok) {
        setMessage({ variant: "error", text: result.error ?? "فعال‌سازی انجام نشد." });
      } else {
        setMessage({ variant: "success", text: "اعلان مرورگر فعال شد. برای همه‌ی دسته‌ها روشن است و هر زمان می‌توانی خاموشش کنی." });
      }
      router.refresh();
    } catch (error) {
      console.error("[push] subscribe failed", error);
      setMessage({ variant: "error", text: "فعال‌سازی اعلان مرورگر انجام نشد؛ اتصال را بررسی کنید." });
    } finally {
      setPushBusy(false);
    }
  };

  const pushEnabledGlobally = pushStatus.subscriptionCount > 0 && pushStatus.anyPushEnabled;

  return (
    <section aria-labelledby="notif-settings-title" className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="notif-settings-title" className="flex items-center gap-2 text-sm font-extrabold text-foreground"><BellRing className="h-4 w-4 text-primary" aria-hidden /> تنظیمات اعلان‌ها</h2>
          <p className="mt-1 text-[11px] leading-6 text-muted-foreground">برای هر دسته، کانال درون‌برنامه‌ای و مرورگر را جداگانه کنترل کن.</p>
        </div>
        <button
          type="button"
          onClick={toggleBrowserPush}
          disabled={pushBusy}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${pushEnabledGlobally ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
          aria-pressed={pushEnabledGlobally}
        >
          <BellRing className="h-4 w-4" aria-hidden />
          {pushBusy ? "در حال انجام…" : pushEnabledGlobally ? "اعلان مرورگر: فعال" : "فعال‌سازی اعلان مرورگر"}
        </button>
      </div>

      {message ? <Alert variant={message.variant} className="mt-3">{message.text}</Alert> : null}
      {!pushStatus.configured ? (
        <p className="mt-2 text-[10px] leading-5 text-muted-foreground">اعلان مرورگر روی این سرور پیکربندی نشده (VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY تنظیم نشده‌اند)؛ درون‌برنامه‌ای همیشه کار می‌کند.</p>
      ) : null}

      <ul className="mt-4 divide-y divide-border">
        {preferences.map((pref) => (
          <li key={pref.category} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{pref.label}</p>
              <p id={`desc-${pref.category}`} className="text-[11px] leading-5 text-muted-foreground">{pref.description}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground">درون‌برنامه</span>
                <Toggle
                  label={`اعلان درون‌برنامه‌ای ${pref.label}`}
                  checked={pref.inAppEnabled}
                  disabled={pending}
                  onChange={(next) => update(pref.category, { inAppEnabled: next })}
                  describedBy={`desc-${pref.category}`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground">مرورگر</span>
                <Toggle
                  label={`اعلان مرورگر ${pref.label}`}
                  checked={pref.pushEnabled}
                  disabled={pending || pushStatus.subscriptionCount === 0}
                  onChange={(next) => update(pref.category, { pushEnabled: next })}
                  describedBy={`desc-${pref.category}`}
                />
              </div>
            </div>
          </li>
        ))}
        <li className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><ShieldCheck className="h-4 w-4 text-success" aria-hidden />امنیت</p>
            <p className="text-[11px] leading-5 text-muted-foreground">اعلان‌های امنیتی حساب — همیشه فعال، بدون امکان خاموش کردن.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1 text-[10px] font-bold text-success">همیشه روشن</span>
        </li>
      </ul>
    </section>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}
