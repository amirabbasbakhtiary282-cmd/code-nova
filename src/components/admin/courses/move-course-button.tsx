"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "@/components/admin/action-state";
import { moveCourseAction } from "@/app/admin/(panel)/courses/actions";

function SubmitButton({ direction, label }: { direction: "up" | "down"; label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" size="sm" loading={pending} aria-label={direction === "up" ? "انتقال دوره به بالا" : "انتقال دوره به پایین"}>
      {label}
    </Button>
  );
}

/**
 * Moves the course one position in the public ordering. Reversible and
 * non-destructive; the server still requires the explicit confirm marker and
 * performs the swap atomically with an audit row.
 */
export function MoveCourseButton({
  slug,
  direction,
  label,
  disabled,
}: {
  slug: string;
  direction: "up" | "down";
  label: string;
  disabled?: boolean;
}) {
  const [state, formAction] = useActionState(
    async (previous: AdminActionState, formData: FormData) => moveCourseAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="confirm" value="yes" />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="direction" value={direction} />
      <fieldset disabled={disabled} className="contents">
        <SubmitButton direction={direction} label={label} />
      </fieldset>
      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status" className="text-xs">
          {state.message}
        </Alert>
      ) : null}
    </form>
  );
}
