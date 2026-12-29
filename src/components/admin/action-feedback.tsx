"use client";

// Outcome feedback for admin actions.
//
// A lifecycle transition (draft → review → approved → published) revalidates
// the page it runs on, so the refreshed page renders the *next* set of
// buttons and the button that was just used — together with any message
// rendered inside it — is replaced in the same commit that confirms the
// action. Feedback rendered inside the action component therefore flashes and
// disappears. The outcome is published to this module-scoped store instead,
// and a single banner (rendered by the admin layout, above the page content)
// subscribes to it: the banner survives the refresh, so the confirmation
// stays readable, and it dismisses itself after a few seconds.
import { useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/alert";

export interface AdminActionFeedbackMessage {
  status: "success" | "error";
  message: string;
}

const DISMISS_AFTER_MS = 10_000;

let current: AdminActionFeedbackMessage | null = null;
let dismissTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AdminActionFeedbackMessage | null {
  return current;
}

/** Server render (and hydration) never shows a stale message. */
function getServerSnapshot(): AdminActionFeedbackMessage | null {
  return null;
}

export function publishAdminActionFeedback(feedback: AdminActionFeedbackMessage): void {
  current = feedback;
  if (dismissTimer) clearTimeout(dismissTimer);
  dismissTimer = setTimeout(() => {
    current = null;
    dismissTimer = null;
    notify();
  }, DISMISS_AFTER_MS);
  notify();
}

/** Renders the latest admin action outcome, if any. Mount once, above page content. */
export function AdminActionFeedback() {
  const feedback = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!feedback) return null;
  return (
    <Alert variant={feedback.status} className="mb-4">
      {feedback.message}
    </Alert>
  );
}
