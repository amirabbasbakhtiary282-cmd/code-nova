// Server-side account-lifecycle guard.
//
// "Is this session's account still allowed access?" — the one question every
// protected surface asks BEFORE touching data, on top of the JWT/session check.
// The JWT carries only the user id, never an enabled flag, so a disabled
// account keeps a cryptographically valid token; this check is what actually
// cuts access off (and restores it instantly when the account is re-enabled).
//
// Reads the user fresh from the database on every call, exactly like the role
// lookup in ./session.ts — a disabled/enabled flip takes effect on the very
// next request, with no token surgery.
import { auth } from "@/auth";
import { getRepositories } from "@/server/repositories";

export interface ActiveAccount {
  id: number;
  name: string | null;
  email: string | null;
  /** Fresh from the DB on every call (provisioned Super Admin, first login). */
  mustChangePassword: boolean;
}

export type AccountAccess =
  | { status: "unauthenticated" }
  /** Verified session, but the account is disabled (or no longer exists). */
  | { status: "disabled"; userId: number }
  | { status: "active"; account: ActiveAccount };

/**
 * Resolves the current session's account from the database. Never throws:
 * missing/invalid sessions are reported, disabled accounts are reported, and
 * the caller chooses the response (redirect, 401/403, or the guest code path).
 */
export async function getActiveAccount(): Promise<AccountAccess> {
  const session = await auth();
  const userId = Number(session?.user?.id);

  if (!session?.user || !Number.isInteger(userId) || userId <= 0) {
    return { status: "unauthenticated" };
  }

  const user = await getRepositories().users.findById(userId);
  if (!user) {
    // The account no longer exists — treat it like a guest, never like a user.
    return { status: "unauthenticated" };
  }
  if (user.disabledAt) {
    return { status: "disabled", userId };
  }

  return {
    status: "active",
    account: {
      id: user.id,
      name: session.user.name ?? null,
      email: session.user.email ?? null,
      mustChangePassword: user.mustChangePassword ?? false,
    },
  };
}

/**
 * Convenience for the feature server actions, which model a missing account
 * as "guest" (guests keep working against local state): returns the active
 * account id, or null for guests AND disabled accounts.
 */
export async function activeAccountId(): Promise<number | null> {
  const access = await getActiveAccount();
  return access.status === "active" ? access.account.id : null;
}
