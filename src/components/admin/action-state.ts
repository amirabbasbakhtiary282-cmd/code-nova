/** Shared shape for admin server-action form states. */
export type AdminActionStatus = "idle" | "success" | "error";

export interface AdminActionState {
  status: AdminActionStatus;
  message: string;
}

export const IDLE_ADMIN_ACTION_STATE: AdminActionState = { status: "idle", message: "" };
