"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IDLE_ADMIN_ACTION_STATE } from "@/components/admin/action-state";
import { updateSettingAction } from "@/app/admin/(panel)/settings/actions";
import type { SettingsViewItem } from "@/server/services/settings";

/**
 * One editable setting. The form is inert for staff without
 * admin:settings:manage (canManage=false) — the Server Action enforces the
 * same rule, so hiding is never the control.
 */
export function SettingForm({ item, canManage }: { item: SettingsViewItem; canManage: boolean }) {
  const [state, formAction, pending] = useActionState(updateSettingAction, IDLE_ADMIN_ACTION_STATE);

  return (
    <form action={formAction} className="mt-4 border-t border-border/60 pt-4">
      <input type="hidden" name="key" value={item.key} />
      {item.kind === "boolean" ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label htmlFor={`enabled-${item.key}`} className="flex cursor-pointer items-center gap-3">
            <input
              id={`enabled-${item.key}`}
              name="enabled"
              type="checkbox"
              defaultChecked={item.value === true}
              disabled={!canManage || pending}
              className="h-5 w-5 accent-[var(--color-primary)]"
            />
            <span className="text-sm font-semibold text-foreground">{item.value === true ? "فعال" : "غیرفعال"}</span>
          </label>
          <Button type="submit" variant="outline" size="sm" disabled={!canManage || pending}>
            {pending ? "در حال ذخیره…" : "ذخیره"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <label htmlFor={`text-${item.key}`} className="sr-only">
            {item.label}
          </label>
          <input
            id={`text-${item.key}`}
            name="text"
            type="text"
            dir="rtl"
            defaultValue={typeof item.value === "string" ? item.value : ""}
            maxLength={item.maxLength ?? 280}
            placeholder="مثلاً: شنبه ساعت ۲۲:۰۰ نگهداری برنامه‌ریزی شده داریم."
            disabled={!canManage || pending}
            autoComplete="off"
            className="field"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted-foreground">حداکثر {item.maxLength ?? 280} نویسه؛ خالی‌بودن اعلان را حذف می‌کند.</p>
            <Button type="submit" variant="outline" size="sm" disabled={!canManage || pending}>
              {pending ? "در حال ذخیره…" : "ذخیره"}
            </Button>
          </div>
        </div>
      )}
      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role={state.status === "success" ? "status" : "alert"} className="mt-3">
          {state.message}
        </Alert>
      ) : null}
      {!canManage ? (
        <p className="mt-2 text-[11px] text-muted-foreground">تغییر این تنظیم فقط برای مدیر ارشد فعال است؛ شما دسترسی خواندن دارید.</p>
      ) : null}
    </form>
  );
}
