// Credential check and account-status check, shared by the Auth.js Credentials
// provider (src/auth.ts) and by tests. Kept free of Auth.js/Next imports so the
// rules are testable against the real database.
import { compare } from "bcryptjs";
import { getRepositories } from "@/server/repositories";

/**
 * Valid bcrypt hash (cost 10) compared against when the account does not
 * exist, so a login attempt against an unknown identifier costs the same
 * bcrypt work as one against a real account. Without it, response timing
 * reveals which identifiers are registered even though the answer itself is
 * generic.
 */
const DUMMY_PASSWORD_HASH = "$2b$10$xM3h0tT.ZRxsl.ULJdMYP.SQdvn8ZlCsIUXcrB5Wjhz7DC4043ueK";

export interface AuthenticatedAccount {
  id: number;
  name: string;
  email: string;
  /**
   * True only for the env-provisioned Super Admin before its first password
   * change. Carried into the JWT by the provider so the edge proxy can force
   * /change-password; authorization decisions always re-read the database.
   */
  mustChangePassword: boolean;
}

/**
 * Resolves a login identifier to an account: an identifier containing "@" is
 * an email, anything else is a username. Usernames are identifiers only —
 * resolving one NEVER grants a role; the bcrypt check below decides, and the
 * account's roles always come from user_roles.
 *
 * Server-env alias: when ADMIN_USERNAME / ADMIN_EMAIL are configured (the
 * provisioned Super Admin), the env username also resolves to the env email
 * account even if that row has no username stored. The same bcrypt check
 * still decides, so knowing the username alone authenticates nobody.
 */
async function resolveAccountByIdentifier(identifier: string) {
  const repos = getRepositories();
  const trimmed = identifier.trim();
  if (trimmed.includes("@")) {
    return repos.users.findByEmail(trimmed);
  }
  const byUsername = await repos.users.findByUsername(trimmed);
  if (byUsername) return byUsername;

  const envUsername = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (envUsername && envEmail && trimmed.toLowerCase() === envUsername) {
    return repos.users.findByEmail(envEmail);
  }
  return null;
}

/**
 * Returns the account when the identifier/password pair is valid. Every
 * failure (unknown identifier, wrong password, disabled account) returns
 * null, so the response never reveals which one applied.
 *
 * A disabled account pays the same bcrypt work and gets the same generic
 * null as any other failure — it is NOT distinguishable from "wrong password".
 * The bcrypt compare always runs, even for disabled accounts, so timing does
 * not leak the disabled bit either.
 */
export async function authenticateCredentials(
  identifier: string,
  password: string,
): Promise<AuthenticatedAccount | null> {
  if (!identifier?.trim() || !password) return null;

  const user = await resolveAccountByIdentifier(identifier);
  if (!user) {
    // Timing equalization: burn the same bcrypt compare a real account costs.
    await compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
    return null;
  }

  const passwordOk = await compare(password, user.passwordHash).catch(() => false);
  if (!passwordOk) return null;
  if (user.disabledAt) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mustChangePassword: user.mustChangePassword ?? false,
  };
}
