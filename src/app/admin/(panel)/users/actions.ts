"use server";

// Server Actions for admin user management.
//
// Security properties (each one is covered by tests/admin-users-access.test.ts):
//  - every action starts with requireAdminPermission(): an unauthenticated
//    caller, a learner, or a forged request is rejected before any input is read;
//  - the actor id comes from the verified session, never from the form;
//  - inputs are read by name from FormData and validated against allowlists
//    (role, operation, id). Unknown fields are ignored (no mass assignment);
//  - the write, its audit_logs row and the last-admin rule commit atomically
//    in the repository (see src/server/repositories/postgres-admin-users.ts);
//  - Next.js Server Actions only accept POST and verify the Origin header
//    against the host, which is the CSRF protection for these mutations;
//  - errors are mapped to safe Persian messages; internal details are logged
//    on the server only.
import { revalidatePath } from "next/cache";
import {
  ForbiddenError,
  requireAdminPermission,
  UnauthenticatedError,
} from "@/server/authz/session";
import {
  AdminInputError,
  AdminPermissionError,
  changeAccountStatus,
  changeUserRole,
  type AdminUserChangeOutcome,
} from "@/server/services/admin-users";
import { getRepositories, RepositoryUnsupportedError } from "@/server/repositories";
import type { AdminUserActionState } from "@/components/admin/users/action-state";

const CONFIRM_REQUIRED = "عملیات تأیید نشده است.";

function failure(message: string): AdminUserActionState {
  return { status: "error", message };
}

async function mapError(error: unknown, operation: string): Promise<AdminUserActionState> {
  if (error instanceof UnauthenticatedError) {
    return failure("نشست شما معتبر نیست؛ دوباره وارد شوید.");
  }
  if (error instanceof ForbiddenError) {
    // Signed in without the admin role: record the refused attempt (actor id and
    // operation only, no target details) before refusing it.
    if (error.userId !== null) {
      await getRepositories()
        .audit.log(error.userId, "admin.access.denied", { operation })
        .catch(() => undefined);
    }
    return failure("دسترسی مدیریت ندارید.");
  }
  if (error instanceof AdminPermissionError) {
    return failure("دسترسی مدیریت ندارید.");
  }
  if (error instanceof AdminInputError || error instanceof RepositoryUnsupportedError) {
    return failure(error.message);
  }
  // Unexpected failure: the transaction was rolled back, so nothing changed.
  console.error("[admin-users] action failed", error instanceof Error ? error.name : "unknown");
  return failure("خطای داخلی رخ داد و تغییری ثبت نشد. دوباره تلاش کنید.");
}

function finish(outcome: AdminUserChangeOutcome): AdminUserActionState {
  if (!outcome.ok) return failure(outcome.message);
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${outcome.user.id}`);
  return { status: "success", message: outcome.message };
}

/** The confirmation dialog posts confirm=yes; anything else is refused. */
function isConfirmed(formData: FormData): boolean {
  return formData.get("confirm") === "yes";
}

/** operation must be one of a small allowlist; anything else is refused. */
function readOperation(formData: FormData): "grant" | "revoke" | "disable" | "enable" | null {
  const operation = formData.get("operation");
  if (operation === "grant" || operation === "revoke" || operation === "disable" || operation === "enable") {
    return operation;
  }
  return null;
}

export async function changeUserRoleAction(
  _previous: AdminUserActionState,
  formData: FormData,
): Promise<AdminUserActionState> {
  try {
    const actor = await requireAdminPermission("admin:users:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const operation = readOperation(formData);
    if (operation !== "grant" && operation !== "revoke") {
      return failure("عملیات نامعتبر است.");
    }

    const outcome = await changeUserRole(actor, {
      targetId: formData.get("userId"),
      role: formData.get("role"),
      grant: operation === "grant",
    });
    return finish(outcome);
  } catch (error) {
    return mapError(error, "user.role");
  }
}

export async function changeAccountStatusAction(
  _previous: AdminUserActionState,
  formData: FormData,
): Promise<AdminUserActionState> {
  try {
    const actor = await requireAdminPermission("admin:users:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const operation = readOperation(formData);
    if (operation !== "disable" && operation !== "enable") {
      return failure("عملیات نامعتبر است.");
    }

    const outcome = await changeAccountStatus(actor, {
      targetId: formData.get("userId"),
      disabled: operation === "disable",
    });
    return finish(outcome);
  } catch (error) {
    return mapError(error, "user.account");
  }
}
