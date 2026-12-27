import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { compare } from "bcryptjs";
import { authConfig, isSecureCookiesEnabled } from "@/auth.config";
import { getRepositories } from "@/server/repositories";

/**
 * Valid bcrypt hash (cost 10) compared against when the account does not
 * exist, so a login attempt against an unknown email costs the same bcrypt
 * work as one against a real account. Without it, response timing reveals
 * which emails are registered even though the answer itself is generic.
 */
const DUMMY_PASSWORD_HASH = "$2b$10$xM3h0tT.ZRxsl.ULJdMYP.SQdvn8ZlCsIUXcrB5Wjhz7DC4043ueK";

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
          if (!email || !password) return null;

          const user = await getRepositories().users.findByEmail(email);
          if (!user) {
            // Timing equalization: burn the same bcrypt compare a real
            // account would cost, then fail with the same generic null.
            await compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
            return null;
          }

          const passwordOk = await compare(password, user.passwordHash).catch(() => false);
          if (!passwordOk) return null;

          return { id: String(user.id), name: user.name, email: user.email };
        },
      }),
    ],
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(requestAuthConfig);
