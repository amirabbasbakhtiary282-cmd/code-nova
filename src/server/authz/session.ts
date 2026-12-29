// Server-side admin authorization guard.
//
// The ONLY way admin pages, route handlers and (future) server actions decide
// access. It takes NO arguments: there is deliberately no parameter through
// which a caller (or a client) could supply a role. The user id comes from
// the verified Auth.js session cookie, and the roles are read fresh from the
// database on every call — so a revoked role stops working immediately, and
// a tampered JWT cannot invent permissions (the JWT carries no role claim).
//
// This module is framework-free on purpose (no next/navigation): it returns
// a discriminated union or throws typed errors, and the caller maps the
// result to `unauthorized()` / `forbidden()` (pages) or 401/403 JSON (APIs).
// That keeps the guard unit-testable with a mocked `auth()` (see
// tests/admin-access.test.ts).
// This module ALSO enforces the account lifecycle (disabled_at): an account
// that is disabled (or no longer exists) can never obtain admin access, even
// with a still-valid JWT. The check goes through ./account.ts, which reads
// the user fresh from the database, so the flip takes effect on the next
// request. A disabled account is reported as `forbidden` (it is authenticated,
// it simply may not pass), which callers map to the usual 403 handling.
import { getActiveAccount } from "./account";
import { getRepositories } from "@/server/repositories";
import { can, type AdminPermission } from "./permissions";

export class UnauthenticatedError extends Error {
  constructor() {
    super("unauthenticated");
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends Error {
  /** Set when the caller is signed in, so the attempt can be audited. */
  readonly userId: number | null;
  constructor(userId: number | null = null) {
    super("forbidden");
    this.name = "ForbiddenError";
    this.userId = userId;
  }
}

export type AdminAccess =
  | { status: "unauthenticated" }
  | {
      status: "forbidden";
      userId: number;
      roles: string[];
      /** Set only when the denial is the forced first-login password change. */
      mustChangePassword?: boolean;
    }
  | {
      status: "authorized";
      userId: number;
      name: string | null;
      email: string | null;
      roles: string[];
    };

/**
 * Resolves the current admin access from the verified session + database.
 * Never throws for missing/invalid sessions — it reports them instead, so
 * callers can choose between a redirect, a 401 page, or a 401 JSON body.
 */
export async function getAdminAccess(): Promise<AdminAccess> {
  const account = await getActiveAccount();

  if (account.status === "unauthenticated") {
    return { status: "unauthenticated" };
  }
  if (account.status === "disabled") {
    // Authenticated but disabled: deny with the non-admin outcome.
    return { status: "forbidden", userId: account.userId, roles: [] };
  }

  const userId = account.account.id;
  const roles = await getRepositories().roles.listRolesForUser(userId);
  // Forced first-login password change: even a genuine Super Admin gets no
  // admin access until the initial password is replaced. The flag is re-read
  // from the DB here (not trusted from the JWT), so this holds server-side
  // for pages and APIs alike.
  if (account.account.mustChangePassword) {
    return { status: "forbidden", userId, roles, mustChangePassword: true };
  }
  if (!can(roles, "admin:access")) {
    return { status: "forbidden", userId, roles };
  }

  return {
    status: "authorized",
    userId,
    name: account.account.name,
    email: account.account.email,
    roles,
  };
}

/**
 * Throwing variant for call sites that cannot render a response themselves
 * (e.g. server actions): UnauthenticatedError / ForbiddenError.
 */
export async function requireAdminAccess(): Promise<Extract<AdminAccess, { status: "authorized" }>> {
  const access = await getAdminAccess();
  if (access.status === "unauthenticated") throw new UnauthenticatedError();
  if (access.status === "forbidden") throw new ForbiddenError(access.userId);
  return access;
}

/**
 * Header visibility check for the permanent «پنل مدیریت» nav link. Decided
 * server-side from the verified session + a fresh DB read (active account,
 * no pending forced password change, admin:access role) — never from the
 * client and never from the JWT's claims. Any failure (guest, disabled,
 * DB error) simply hides the link; every admin page/API still enforces its
 * own guard regardless. Returns a boolean only: no roles or account data
 * are exposed to the client through this path.
 */
export async function canSeeAdminPanel(): Promise<boolean> {
  try {
    const account = await getActiveAccount();
    if (account.status !== "active" || account.account.mustChangePassword) return false;
    const roles = await getRepositories().roles.listRolesForUser(account.account.id);
    return can(roles, "admin:access");
  } catch {
    return false;
  }
}

/** Narrowed access object returned only after a successful admin check. */
export type AuthorizedAdmin = Extract<AdminAccess, { status: "authorized" }>;

/**
 * Admin check plus a fine-grained permission. The role comes from the
 * database (via getAdminAccess), never from the caller. Use this in server
 * actions and services; the permission argument is the code's own constant.
 */
export async function requireAdminPermission(permission: AdminPermission): Promise<AuthorizedAdmin> {
  const access = await requireAdminAccess();
  if (!can(access.roles, permission)) throw new ForbiddenError(access.userId);
  return access;
}
