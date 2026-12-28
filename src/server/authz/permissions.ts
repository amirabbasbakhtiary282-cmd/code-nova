// Central, pure RBAC policy for the admin panel (phase 1).
//
// This module has NO database, session, or framework imports on purpose: the
// permission decision must be unit-testable in isolation (see
// tests/admin-permissions.test.ts) and reusable from pages, route handlers
// and future server actions without pulling in next-auth or Drizzle.
//
// Current model (phase 1):
// - Roles live in the existing `user_roles` table as free text. The only
//   privileged role granted today is `admin`.
// - `learner` and `mentor` are ordinary learner roles: they grant NO admin
//   permission. Access is deny-by-default — an unknown, empty, or future
//   role string grants nothing until it is explicitly mapped below.
// - Future roles (super_admin, content_manager, instructor, moderator,
//   analyst) are RESERVED names only. They are intentionally absent from
//   ROLE_PERMISSIONS, so even if such a row exists in the database it grants
//   nothing until a later phase maps it. Adding a role later is a one-line
//   mapping change here — no schema migration is required because `role` is
//   free text (see docs/ADMIN.md for the full model and its limits).
//
// Roles are always read from the database by the session guard
// (./session.ts) — never from client input, query params, or the JWT — so
// revoking a role takes effect on the very next request.

/** Roles that exist in the product today. */
export const KNOWN_ROLES = ["learner", "mentor", "admin"] as const;
export type KnownRole = (typeof KNOWN_ROLES)[number];

/**
 * Reserved role names for future phases. Listed so the vocabulary is
 * documented in one place; none of them grants any permission yet.
 */
export const FUTURE_ROLES = [
  "super_admin",
  "content_manager",
  "instructor",
  "moderator",
  "analyst",
] as const;
export type FutureRole = (typeof FUTURE_ROLES)[number];

/** The single privileged role in phase 1. */
export const ADMIN_ROLE = "admin" as const;

/** Fine-grained admin permissions. Pages/APIs ask for one of these. */
export type AdminPermission =
  | "admin:access"
  | "admin:stats:view"
  | "admin:users:view"
  | "admin:users:manage"
  | "admin:courses:view"
  | "admin:courses:manage"
  | "admin:content:view"
  | "admin:content:manage"
  | "admin:blog:view"
  | "admin:reports:view"
  | "admin:security:view"
  | "admin:settings:view";

export const ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:stats:view",
  "admin:users:view",
  "admin:users:manage",
  "admin:courses:view",
  "admin:courses:manage",
  "admin:content:view",
  "admin:content:manage",
  "admin:blog:view",
  "admin:reports:view",
  "admin:security:view",
  "admin:settings:view",
];

/**
 * Role → permissions mapping. Deny-by-default: any role not listed here
 * (learner, mentor, future roles, typos, legacy junk) grants nothing.
 */
const ROLE_PERMISSIONS: Readonly<Record<string, readonly AdminPermission[]>> = {
  [ADMIN_ROLE]: ADMIN_PERMISSIONS,
};

/**
 * Normalizes untrusted role input (database rows, session data) into a
 * deduped list of lowercase role names. Non-array input, non-string entries
 * and blanks are dropped — they can never accidentally grant access.
 */
export function normalizeRoles(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const normalized = new Set<string>();
  for (const entry of input) {
    if (typeof entry !== "string") continue;
    const role = entry.trim().toLowerCase();
    if (role) normalized.add(role);
  }
  return [...normalized];
}

export function hasRole(roles: readonly string[], role: string): boolean {
  const wanted = role.trim().toLowerCase();
  if (!wanted) return false;
  return normalizeRoles(roles).includes(wanted);
}

/** Phase-1 admin check: the user holds the `admin` role. */
export function isAdmin(roles: readonly string[]): boolean {
  return hasRole(roles, ADMIN_ROLE);
}

/** All admin permissions granted by the given roles (union). */
export function permissionsForRoles(roles: readonly string[]): ReadonlySet<AdminPermission> {
  const granted = new Set<AdminPermission>();
  for (const role of normalizeRoles(roles)) {
    for (const permission of ROLE_PERMISSIONS[role] ?? []) {
      granted.add(permission);
    }
  }
  return granted;
}

/** Whether the given roles grant a specific admin permission. */
export function can(roles: readonly string[], permission: AdminPermission): boolean {
  return permissionsForRoles(roles).has(permission);
}
