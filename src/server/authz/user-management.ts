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
 * Roles an admin may grant or revoke from the panel. Deliberately a short
 * allowlist: future roles (super_admin, content_manager, instructor,
 * moderator, analyst) are NOT assignable until their permissions exist, so a
 * request that names them is rejected instead of silently creating a role
 * that grants nothing.
 */
export const ASSIGNABLE_ROLES = ["mentor", "admin"] as const;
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
  targetDisabled: boolean;
  role: string;
  grant: boolean;
  /** Number of accounts that are both admin and NOT disabled, right now. */
  activeAdminCount: number;
}

export interface StatusChangeInput {
  actorId: number;
  targetId: number;
  targetRoles: readonly string[];
  targetDisabled: boolean;
  disable: boolean;
  activeAdminCount: number;
}

/**
 * Role grant/revoke rules:
 *  - only ASSIGNABLE_ROLES can be changed (learner is the base role; future
 *    roles are reserved);
 *  - a no-op (granting a held role, revoking a missing one) is allowed and
 *    reports changed=false so the caller writes no audit entry;
 *  - an admin cannot revoke their own admin role (prevents accidental lockout);
 *  - the last ACTIVE admin cannot lose the admin role. Disabled admins do not
 *    count: they cannot use the panel anyway.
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
    const targetIsActiveAdmin = hasRole(input.targetRoles, ADMIN_ROLE) && !input.targetDisabled;
    if (targetIsActiveAdmin && input.activeAdminCount <= 1) {
      return { allowed: false, reason: "last_active_admin" };
    }
  }

  return { allowed: true, changed: true };
}

/**
 * Account status rules:
 *  - disabling yourself is refused (prevents accidental lockout);
 *  - disabling the last ACTIVE admin is refused;
 *  - enabling and re-enabling are always allowed; a no-op reports changed=false.
 */
export function evaluateStatusChange(input: StatusChangeInput): UserMutationDecision {
  if (input.targetDisabled === input.disable) {
    return { allowed: true, changed: false };
  }

  if (input.disable) {
    if (input.actorId === input.targetId) {
      return { allowed: false, reason: "self_action" };
    }
    const targetIsActiveAdmin = hasRole(input.targetRoles, ADMIN_ROLE) && !input.targetDisabled;
    if (targetIsActiveAdmin && input.activeAdminCount <= 1) {
      return { allowed: false, reason: "last_active_admin" };
    }
  }

  return { allowed: true, changed: true };
}
