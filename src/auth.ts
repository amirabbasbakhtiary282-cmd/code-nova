import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { authConfig, isSecureCookiesEnabled } from "@/auth.config";
import { authenticateCredentials } from "@/server/authz/credentials";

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
          // The login form says «نام کاربری یا ایمیل»: the identifier may be
          // an email or a username (the Super Admin's env-provisioned one).
          // Resolution + bcrypt happen server-side in authenticateCredentials;
          // no role is ever derived from the identifier.
          identifier: { label: "نام کاربری یا ایمیل", type: "text" },
          password: { label: "رمز عبور", type: "password" },
        },
        async authorize(credentials) {
          const rawIdentifier =
            typeof credentials?.identifier === "string" ? credentials.identifier : "";
          const identifier = rawIdentifier.trim();
          const password = typeof credentials?.password === "string" ? credentials.password : "";
          // Wrong password and unknown identifier both yield null.
          const account = await authenticateCredentials(identifier, password);
          if (!account) return null;
          return {
            id: String(account.id),
            name: account.name,
            email: account.email,
            // Read once by the JWT callback into token.mustChangePassword so
            // the edge proxy can force the first-login password change.
            mustChangePassword: account.mustChangePassword,
          };
        },
      }),
    ],
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(requestAuthConfig);
