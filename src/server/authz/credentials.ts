// Credential check and account-status check, shared by the Auth.js Credentials
// provider (src/auth.ts) and by tests. Kept free of Auth.js/Next imports so the
// rules are testable against the real database.
import { compare } from "bcryptjs";
import { getRepositories } from "@/server/repositories";

/**
 * Valid bcrypt hash (cost 10) compared against when the account does not
 * exist, so a login attempt against an unknown email costs the same bcrypt
 * work as one against a real account. Without it, response timing reveals
 * which emails are registered even though the answer itself is generic.
 */
const DUMMY_PASSWORD_HASH = "$2b$10$xM3h0tT.ZRxsl.ULJdMYP.SQdvn8ZlCsIUXcrB5Wjhz7DC4043ueK";

export interface AuthenticatedAccount {
  id: number;
  name: string;
  email: string;
}

/**
 * Returns the account when the email/password pair is valid. Every failure
 * (unknown email, wrong password, disabled account) returns null, so the
 * response never reveals which one applied.
 *
 * A disabled account pays the same bcrypt work and gets the same generic
 * null as any other failure — it is NOT distinguishable from "wrong password".
 * The bcrypt compare always runs, even for disabled accounts, so timing does
 * not leak the disabled bit either.
 */
export async function authenticateCredentials(email: string, password: string): Promise<AuthenticatedAccount | null> {
  if (!email || !password) return null;

  const user = await getRepositories().users.findByEmail(email);
  if (!user) {
    // Timing equalization: burn the same bcrypt compare a real account costs.
    await compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
    return null;
  }

  const passwordOk = await compare(password, user.passwordHash).catch(() => false);
  if (!passwordOk) return null;
  if (user.disabledAt) return null;

  return { id: user.id, name: user.name, email: user.email };
}
