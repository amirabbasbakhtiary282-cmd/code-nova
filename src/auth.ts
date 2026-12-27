import NextAuth, { type Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { authConfig, isSecureCookiesEnabled } from "@/auth.config";
import { authenticateCredentials, isActiveAccount } from "@/server/authz/credentials";

function forwardedPublicOrigin(requestHeaders: Headers): string | undefined {
  const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const host = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim();
  if ((protocol !== "http" && protocol !== "https") || !host) return undefined;

  try {
    const url = new URL(`${protocol}://${host}`);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

async function requestAuthConfig(request?: Request) {
  // The preview terminates HTTPS before forwarding to Next. Use its forwarded
  // protocol consistently for Auth.js API handlers and server actions, or the
  // secure session cookie issued at sign-in cannot be cleared at sign-out.
  const requestHeaders = request?.headers ?? (await headers());
  const publicOrigin = forwardedPublicOrigin(requestHeaders);
  // Same shared derivation as auth.config.ts — see isSecureCookiesEnabled.
  const useSecureCookies = isSecureCookiesEnabled();

  return {
    ...authConfig,
    useSecureCookies,
    callbacks: {
      ...authConfig.callbacks,
      redirect({ url, baseUrl }: { url: string; baseUrl: string }) {
        const safeBase = publicOrigin ?? baseUrl;
        try {
          const destination = new URL(url, safeBase);
          return destination.origin === safeBase ? destination.toString() : safeBase;
        } catch {
          return safeBase;
        }
      },
    },
    providers: [
      Credentials({
        name: "credentials",
        credentials: {
          email: { label: "ایمیل", type: "email" },
          password: { label: "رمز عبور", type: "password" },
        },
        async authorize(credentials) {
          const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
          const password = typeof credentials?.password === "string" ? credentials.password : "";
          // Wrong password, unknown email and disabled account all yield null.
          const account = await authenticateCredentials(email, password);
          if (!account) return null;
          return { id: String(account.id), name: account.name, email: account.email };
        },
      }),
    ],
  };
}

const nextAuth = NextAuth(requestAuthConfig);

export const { handlers, signIn, signOut } = nextAuth;

/**
 * The application's session reader. Wraps Auth.js `auth()` so that a session
 * whose account has been disabled (or deleted) resolves to null everywhere:
 * pages, route handlers, server actions and the admin guard. The JWT cookie
 * itself cannot be revoked, so this per-request account check is what makes
 * disabling take effect immediately.
 */
export async function auth(): Promise<Session | null> {
  const session = await nextAuth.auth();
  const userId = Number(session?.user?.id);
  if (!session?.user || !(await isActiveAccount(userId))) return null;
  return session;
}
