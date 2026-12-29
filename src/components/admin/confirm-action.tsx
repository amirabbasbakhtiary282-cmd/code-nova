"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "./action-state";
import { publishAdminActionFeedback } from "./action-feedback";

type AdminAction = (state: AdminActionState, formData: FormData) => Promise<AdminActionState>;

interface ConfirmActionProps {
  action: AdminAction;
  /** Hidden fields sent with the request (slug, operation, …). */
  fields: Record<string, string>;
  triggerLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  /** Disables the trigger and explains why. The server enforces the rule too. */
  disabledReason?: string;
  /**
   * Where the success confirmation is rendered.
   *
   * "inline" keeps it under the trigger — correct while the trigger survives
   * the action. "banner" publishes it to the admin feedback banner, for
   * actions that change the entity's status: the revalidated page then
   * replaces the trigger, so a message owned by the trigger would vanish.
   */
  feedback?: "inline" | "banner";
}

/**
 * A sensitive admin action behind an explicit confirmation step. The dialog
 * only collects intent: authorization and the business rules are enforced by
 * the Server Action, so hiding or disabling this button is never the control.
 */
export function ConfirmAction({
  action,
  fields,
  triggerLabel,
  title,
  description,
  confirmLabel,
  danger = false,
  disabledReason,
  feedback = "inline",
}: ConfirmActionProps) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => {
      const next = await action(previous, formData);
      // Close only on success; on error the dialog stays open with the message.
      if (next.status === "success") {
        setOpen(false);
        if (feedback === "banner") publishAdminActionFeedback({ status: "success", message: next.message });
      }
      return next;
    },
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          type="button"
          variant={danger ? "danger" : "outline"}
          size="sm"
          disabled={Boolean(disabledReason)}
          onClick={() => setOpen(true)}
        >
          {triggerLabel}
        </Button>
      </div>
      {disabledReason ? <p className="text-xs leading-relaxed text-muted-foreground">{disabledReason}</p> : null}

      {feedback === "inline" && state.status === "success" && !open ? (
        <Alert variant="success">{state.message}</Alert>
      ) : null}
      {state.status === "error" && !open ? <Alert variant="error">{state.message}</Alert> : null}

      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <form action={formAction} className="flex flex-col gap-4">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {/* Explicit confirmation marker: the server refuses the action without it. */}
          <input type="hidden" name="confirm" value="yes" />

          <p className="text-sm leading-7 text-muted-foreground">{description}</p>
          {state.status === "error" && open ? <Alert variant="error">{state.message}</Alert> : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>
              انصراف
            </Button>
            <Button type="submit" size="sm" variant={danger ? "danger" : "primary"} loading={pending} className="min-w-28">
              {confirmLabel}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
