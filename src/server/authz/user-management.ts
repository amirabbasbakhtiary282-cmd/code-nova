// Pure policy for the admin user-management module (phase 2).
//
// No database, session or framework imports: every rule that decides whether
// an admin may change another account is here, so it can be unit-tested in
// isolation (tests/admin-user-policy.test.ts). The repository calls these
// functions INSIDE the same transaction that performs the write, after taking
// a global lock, so the decision always sees the state it is applied to.
import { ADMIN_ROLE, hasRole } from "./permissions";

/** Base role every account keeps. It is never granted or revoked from the panel. */
export const BASE_ROLE = "learner" as const;

/**
 * Roles an admin may grant or revoke from the panel. `super_admin` is
 * deliberately NOT assignable from the panel (it carries settings/roles
 * mutation); it is provisioned manually, exactly like the first admin.
 * Everything else staff-facing is assignable so day-2 operations don't
 * require database access.
 */
export const ASSIGNABLE_ROLES = [
  "mentor",
  "admin",
  "content_manager",
  "writer",
  "reviewer",
  "instructor",
  "moderator",
  "analyst",
] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export function isAssignableRole(value: unknown): value is AssignableRole {
  return typeof value === "string" && (ASSIGNABLE_ROLES as readonly string[]).includes(value);
}

export type UserMutationDenial =
  | "not_assignable"
  | "self_action"
  | "last_active_admin";

export type UserMutationDecision =
  | { allowed: false; reason: UserMutationDenial }
  | { allowed: true; changed: boolean };

export interface RoleChangeInput {
  actorId: number;
  targetId: number;
  targetRoles: readonly string[];
  role: string;
  grant: boolean;
  /** Number of accounts that currently hold the admin role. */
  adminCount: number;
}

/**
 * Role grant/revoke rules:
 *  - only ASSIGNABLE_ROLES can be changed (learner is the base role; future
 *    roles are reserved);
 *  - a no-op (granting a held role, revoking a missing one) is allowed and
 *    reports changed=false so the caller writes no audit entry;
 *  - an admin cannot revoke their own admin role (prevents accidental lockout);
 *  - the last admin cannot lose the admin role.
 */
export function evaluateRoleChange(input: RoleChangeInput): UserMutationDecision {
  if (!isAssignableRole(input.role)) {
    return { allowed: false, reason: "not_assignable" };
  }

  const held = hasRole(input.targetRoles, input.role);
  if (held === input.grant) {
    return { allowed: true, changed: false };
  }

  if (!input.grant && input.role === ADMIN_ROLE) {
    if (input.actorId === input.targetId) {
      return { allowed: false, reason: "self_action" };
    }
    if (hasRole(input.targetRoles, ADMIN_ROLE) && input.adminCount <= 1) {
      return { allowed: false, reason: "last_active_admin" };
    }
  }

  return { allowed: true, changed: true };
}

export type AccountStatusDenial = "self_action" | "last_active_admin";

export type AccountStatusDecision =
  | { allowed: false; reason: AccountStatusDenial }
  | { allowed: true; changed: boolean };

export interface AccountStatusInput {
  actorId: number;
  targetId: number;
  targetRoles: readonly string[];
  /** Current disabled state of the target (NULL = enabled). */
  targetDisabledAt: Date | null;
  /** Number of currently ENABLED accounts that hold the admin role (including the target when enabled). */
  enabledAdminCount: number;
  /** true = disable, false = enable. */
  disabled: boolean;
}

/**
 * Account-disable rules:
 *  - a change is only meaningful when the state actually flips; otherwise the
 *    call succeeds with changed=false and no audit entry is written;
 *  - an actor cannot disable their own account (prevents self lockout);
 *  - the last enabled administrator cannot be disabled: an admin account that
 *    is already disabled no longer counts towards keeping the panel usable;
 *  - re-enabling has no denial rule.
 */
export function evaluateAccountStatus(input: AccountStatusInput): AccountStatusDecision {
  if (!input.disabled) {
    // Enabling: a no-op when the account is already enabled; always allowed.
    return { allowed: true, changed: input.targetDisabledAt !== null };
  }

  // Disabling — no-op when already disabled (checked before any lockout rule).
  if (input.targetDisabledAt !== null) {
    return { allowed: true, changed: false };
  }

  if (input.actorId === input.targetId) {
    return { allowed: false, reason: "self_action" };
  }

  if (hasRole(input.targetRoles, ADMIN_ROLE) && input.enabledAdminCount <= 1) {
    return { allowed: false, reason: "last_active_admin" };
  }

  return { allowed: true, changed: true };
}
