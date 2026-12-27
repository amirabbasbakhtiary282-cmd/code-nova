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
import { auth } from "@/auth";
import { getRepositories } from "@/server/repositories";
import { isAdmin } from "./permissions";

export class UnauthenticatedError extends Error {
  constructor() {
    super("unauthenticated");
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden");
    this.name = "ForbiddenError";
  }
}

export type AdminAccess =
  | { status: "unauthenticated" }
  | { status: "forbidden"; userId: number; roles: string[] }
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
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!session?.user || !Number.isInteger(userId) || userId <= 0) {
    return { status: "unauthenticated" };
  }

  const roles = await getRepositories().roles.listRolesForUser(userId);
  if (!isAdmin(roles)) {
    return { status: "forbidden", userId, roles };
  }

  return {
    status: "authorized",
    userId,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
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
  if (access.status === "forbidden") throw new ForbiddenError();
  return access;
}
