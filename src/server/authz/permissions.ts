// Central, pure RBAC policy for the admin panel (phase 1).
//
// This module has NO database, session, or framework imports on purpose: the
// permission decision must be unit-testable in isolation (see
// tests/admin-permissions.test.ts) and reusable from pages, route handlers
// and future server actions without pulling in next-auth or Drizzle.
//
// Current model (phase 2):
// - Roles live in the existing `user_roles` table as free text. There is no
//   schema change for roles; the mapping below is the single source of truth.
// - `learner` and `mentor` are ordinary learner roles: they grant NO admin
//   permission. Access is deny-by-default — an unknown, empty, or future
//   role string grants nothing until it is explicitly mapped below.
// - Staff roles map to fine-grained permissions (see ROLE_PERMISSIONS):
//     super_admin     → everything, including settings mutation and role grants
//     admin           → full operational access (no settings mutation, no role grants)
//     content_manager → courses + content (author + review tiers) + blog review,
//                       no user/security/settings
//     writer          → blog posts only (own posts; cannot publish)
//     reviewer        → blog review/publish queue + Content Studio review tier
//                       (approve/reject/publish; cannot edit content)
//     instructor      → read-only courses + content
//     moderator       → blog report moderation only
//     analyst         → aggregate stats + reports + feedback triage only
//   The panel gate (`admin:access`) is required for every entry below;
//   nothing else opens the /admin subtree.
//
// Roles are always read from the database by the session guard
// (./session.ts) — never from client input, query params, or the JWT — so
// revoking a role takes effect on the very next request.

/** Roles that exist in the product today. */
export const KNOWN_ROLES = [
  "learner",
  "mentor",
  "admin",
  "super_admin",
  "content_manager",
  "writer",
  "reviewer",
  "instructor",
  "moderator",
  "analyst",
] as const;
export type KnownRole = (typeof KNOWN_ROLES)[number];

/** Role names reserved but still granting nothing (deny-by-default holds). */
export const FUTURE_ROLES = [] as const;
export type FutureRole = (typeof FUTURE_ROLES)[number];

export const ADMIN_ROLE = "admin" as const;
/** Operational roles granted through the admin panel or provisioned manually. */
export const SUPER_ADMIN_ROLE = "super_admin" as const;
export const CONTENT_MANAGER_ROLE = "content_manager" as const;
export const WRITER_ROLE = "writer" as const;
export const REVIEWER_ROLE = "reviewer" as const;
export const INSTRUCTOR_ROLE = "instructor" as const;
export const MODERATOR_ROLE = "moderator" as const;
export const ANALYST_ROLE = "analyst" as const;

/** Every role that may enter the admin subtree with at least one permission. */
export const STAFF_ROLES = [
  ADMIN_ROLE,
  SUPER_ADMIN_ROLE,
  CONTENT_MANAGER_ROLE,
  WRITER_ROLE,
  REVIEWER_ROLE,
  INSTRUCTOR_ROLE,
  MODERATOR_ROLE,
  ANALYST_ROLE,
] as const;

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
  // Content Studio review tier: approve/reject/publish lessons & exercises
  // (author tier `content:manage` edits and submits but cannot publish).
  | "admin:content:review"
  | "admin:blog:view"
  | "admin:blog:manage"
  | "admin:blog:review"
  | "admin:blog:moderate"
  | "admin:reports:view"
  | "admin:feedback:view"
  | "admin:security:view"
  | "admin:settings:view"
  | "admin:settings:manage"
  | "admin:roles:manage";

/**
 * `admin` — everything an operator can do, minus the two super-admin-only
 * codes (settings mutation and role grants that create new staff). Kept
 * stable: existing operational runbooks assume admin can manage content,
 * courses, users, blog and view security/reports/settings.
 */
export const ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:stats:view",
  "admin:users:view",
  "admin:users:manage",
  "admin:courses:view",
  "admin:courses:manage",
  "admin:content:view",
  "admin:content:manage",
  "admin:content:review",
  "admin:blog:view",
  "admin:blog:manage",
  "admin:blog:review",
  "admin:blog:moderate",
  "admin:reports:view",
  "admin:security:view",
  "admin:settings:view",
  "admin:feedback:view",
];

/** `super_admin` — ADMIN_PERMISSIONS plus settings/roles mutation. */
export const SUPER_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  ...ADMIN_PERMISSIONS,
  "admin:settings:manage",
  "admin:roles:manage",
];

const CONTENT_MANAGER_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:courses:view",
  "admin:courses:manage",
  "admin:content:view",
  "admin:content:manage",
  "admin:content:review",
  "admin:blog:view",
  "admin:blog:manage",
  "admin:blog:review",
  "admin:feedback:view",
];

/** Writes posts; cannot publish them (publishing needs blog:review). Own posts only — enforced in the service. */
const WRITER_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:blog:view",
  "admin:blog:manage",
];

/**
 * Review tier: approves/rejects/publishes blog posts AND Content Studio
 * lessons/exercises (content:review). Deliberately cannot edit content
 * (no content:manage) — author/reviewer separation of duties.
 */
const REVIEWER_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:blog:view",
  "admin:blog:review",
  "admin:content:view",
  "admin:content:review",
];

/** Read-only operational access to courses/content (advises the content team). */
const INSTRUCTOR_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:courses:view",
  "admin:content:view",
];

/** Resolves content reports (hides content); cannot publish or edit content. */
const MODERATOR_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:blog:view",
  "admin:blog:moderate",
];

/** Aggregated analytics + feedback triage only — no user-level data. */
const ANALYST_PERMISSIONS: readonly AdminPermission[] = [
  "admin:access",
  "admin:stats:view",
  "admin:reports:view",
  "admin:feedback:view",
];

/**
 * Role → permissions mapping. Deny-by-default: any role not listed here
 * (learner, mentor, future roles, typos, legacy junk) grants nothing.
 */
const ROLE_PERMISSIONS: Readonly<Record<string, readonly AdminPermission[]>> = {
  [ADMIN_ROLE]: ADMIN_PERMISSIONS,
  [SUPER_ADMIN_ROLE]: SUPER_ADMIN_PERMISSIONS,
  [CONTENT_MANAGER_ROLE]: CONTENT_MANAGER_PERMISSIONS,
  [WRITER_ROLE]: WRITER_PERMISSIONS,
  [REVIEWER_ROLE]: REVIEWER_PERMISSIONS,
  [INSTRUCTOR_ROLE]: INSTRUCTOR_PERMISSIONS,
  [MODERATOR_ROLE]: MODERATOR_PERMISSIONS,
  [ANALYST_ROLE]: ANALYST_PERMISSIONS,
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

/** Backwards-compatible: true for the `admin` role (and super_admin, which is a superset). */
export function isAdmin(roles: readonly string[]): boolean {
  return hasRole(roles, ADMIN_ROLE) || hasRole(roles, SUPER_ADMIN_ROLE);
}

export function isSuperAdmin(roles: readonly string[]): boolean {
  return hasRole(roles, SUPER_ADMIN_ROLE);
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
