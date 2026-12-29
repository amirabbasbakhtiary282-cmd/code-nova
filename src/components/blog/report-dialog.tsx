"use client";

import { useActionState, useState } from "react";
import { Flag } from "lucide-react";
import { reportContentAction, type BlogActionState, IDLE_BLOG_ACTION_STATE } from "@/app/blog/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const REASON_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "spam", label: "هرزنامه / تبلیغات" },
  { value: "abuse", label: "توهین، آزار یا محتوای مضر" },
  { value: "misinformation", label: "اطلاعات نادرست" },
  { value: "copyright", label: "نقض حق تکثیر" },
  { value: "appeal", label: "اعتراض به تصمیم نظارتی (نویسنده)" },
  { value: "other", label: "سایر" },
];

/** Shared dialog for reporting a post or a comment. */
export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  defaultAppeal = false,
}: {
  open: boolean;
  onClose: () => void;
  targetType: "post" | "comment";
  targetId: string;
  defaultAppeal?: boolean;
}) {
  const [state, formAction, pending] = useActionState(reportContentAction, IDLE_BLOG_ACTION_STATE);
  const [reason, setReason] = useState(defaultAppeal ? "appeal" : "spam");

  // Reset the reason selection when the dialog is reopened (adjust-during-render
  // pattern — avoids setState inside an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setReason(defaultAppeal ? "appeal" : "spam");
  }

  return (
    <Dialog open={open} onClose={onClose} title="گزارش محتوا">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="targetType" value={targetType} />
        <input type="hidden" name="targetId" value={targetId} />
        <input type="hidden" name="isAppeal" value={reason === "appeal" ? "true" : "false"} />

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-foreground">دلیل گزارش</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {REASON_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex cursor-pointer items-center gap-2 rounded-[1.35rem] border px-3 py-2 text-sm leading-6 transition-colors ${
                  reason === option.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/40"
                }`}
              >
                <input type="radio" name="reason" value={option.value} checked={reason === option.value} onChange={() => setReason(option.value)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <Textarea name="details" rows={3} maxLength={1000} placeholder="توضیح تکمیلی (اختیاری)…" aria-label="توضیح گزارش" />

        {state.status === "error" ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
        {state.status === "success" ? <Alert variant="success" role="status">{state.message}</Alert> : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={pending}>بستن</Button>
          <Button type="submit" size="sm" loading={pending}>
            <Flag className="h-4 w-4" aria-hidden /> ثبت گزارش
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
