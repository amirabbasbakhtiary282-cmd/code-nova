// Shared result shape for admin user Server Actions. Lives outside the
// "use server" module because a server-action file may only export async
// functions, and client components import this type and initial value.
export interface AdminUserActionState {
  status: "idle" | "success" | "error";
  message: string;
}

export const IDLE_ADMIN_USER_ACTION_STATE: AdminUserActionState = { status: "idle", message: "" };
