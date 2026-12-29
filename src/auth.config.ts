import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe NextAuth config — imported by src/proxy.ts which runs in the
 * edge runtime and must NOT pull in Node-only modules (better-sqlite3,
 * bcryptjs). The Credentials provider (which needs the DB) is added only
 * in src/auth.ts.
 */
/**
 * Whether session cookies must use the `__Secure-` prefix / Secure flag.
 * One shared derivation for the edge proxy and the Node runtime so the two
 * can never disagree (a disagreement makes sign-out fail to clear the cookie
 * issued at sign-in):
 *  - AUTH_URL set  → follow its scheme (explicit operator intent; keeps the
 *    plain-HTTP local-dev and preview setups working);
 *  - AUTH_URL unset in production → secure: a production deployment is
 *    expected to sit behind TLS, and silently issuing non-Secure session
 *    cookies there would leak them over any plaintext request.
 */
export function isSecureCookiesEnabled(): boolean {
  const authUrl = (process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "").trim();
  if (authUrl) return authUrl.startsWith("https://");
  return process.env.NODE_ENV === "production";
}

export const authConfig = {
  // The app is designed to run behind a preview/reverse proxy whose public
  // host varies (see forwarded-header handling below), so the standard
  // localhost-only host validation must be relaxed. Session cookies remain
  // HMAC-signed with AUTH_SECRET and credentials are bcrypt-hashed.
  trustHost: true,
  // Cookie scheme must be identical in the edge proxy and the Node runtime,
  // so it is derived from AUTH_URL once — never from NODE_ENV or per-request
  // headers. Serve the app over HTTPS in production (set AUTH_URL to the
  // public https origin) to get __Secure cookies there, and plain HTTP for
  // local development with working sessions.
  useSecureCookies: isSecureCookiesEnabled(),
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  providers: [],
  callbacks: {
    authorized({ auth: session, request }) {
      const { pathname } = request.nextUrl;
      // Forced first-login password change (provisioned Super Admin): while
      // the JWT flag is set, page navigation bounces to /change-password.
      // The flag is only a gate — the change itself is verified against the
      // database, and after a successful change the user signs in again, so
      // the next JWT carries mustChangePassword=false. API routes still get
      // their own JSON authorization (admin APIs additionally deny via the
      // server-side guard, which re-reads the flag from the database).
      const mustChangePassword =
        (session?.user as { mustChangePassword?: unknown } | undefined)?.mustChangePassword === true;
      if (mustChangePassword) {
        const allowed =
          pathname.startsWith("/change-password") ||
          pathname.startsWith("/api/auth") ||
          pathname.startsWith("/api/");
        if (!allowed) {
          const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
          const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
          let origin = request.nextUrl.origin;
          if (host && (protocol === "http" || protocol === "https")) {
            try {
              const forwardedUrl = new URL(`${protocol}://${host}`);
              if (!forwardedUrl.username && !forwardedUrl.password && forwardedUrl.pathname === "/") {
                origin = forwardedUrl.origin;
              }
            } catch {
              // Fall back to Next's request origin if the proxy header is malformed.
            }
          }
          return Response.redirect(new URL("/change-password", origin), 307);
        }
        return true;
      }
      // /admin requires a session here (guests → /login). Authorization
      // (the admin role) is NOT decided at the edge: the proxy has no
      // database access, so the admin layout/pages/API re-check the role
      // server-side and answer 403 for authenticated non-admins. The proxy
      // only proves "someone is logged in"; the server proves "this user
      // may administer". /api/admin/* is intentionally NOT listed: API
      // callers must get JSON 401/403 from the route handler, not an HTML
      // login redirect.
      const isProtected =
        pathname.startsWith("/dashboard") ||
        pathname.startsWith("/profile") ||
        pathname.startsWith("/admin") ||
        pathname.startsWith("/path") ||
        pathname.startsWith("/onboarding") ||
        pathname.startsWith("/notifications");
      if (!isProtected || session?.user) return true;

      // When TLS terminates at the preview/reverse proxy, Next's internal URL
      // can be 0.0.0.0. Build the login redirect from forwarded public headers
      // so the browser never receives an internal callback host.
      const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
      const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
      let origin = request.nextUrl.origin;
      if (host && (protocol === "http" || protocol === "https")) {
        try {
          const forwardedUrl = new URL(`${protocol}://${host}`);
          if (!forwardedUrl.username && !forwardedUrl.password && forwardedUrl.pathname === "/") {
            origin = forwardedUrl.origin;
          }
        } catch {
          // Fall back to Next's request origin if the proxy header is malformed.
        }
      }

      const loginUrl = new URL("/login", origin);
      loginUrl.searchParams.set("callbackUrl", new URL(`${pathname}${request.nextUrl.search}`, origin).toString());
      return Response.redirect(loginUrl, 307);
    },
    jwt({ token, user }) {
      if (user?.id) {
        token.userId = String(user.id);
        // Set only at sign-in from the verified DB account (see authorize);
        // never taken from client input. Boolean only — no sensitive data.
        token.mustChangePassword =
          (user as { mustChangePassword?: unknown }).mustChangePassword === true;
      }
      return token;
    },
    session({ session, token }) {
      if (token.userId) {
        session.user.id = String(token.userId);
      }
      (session.user as { mustChangePassword?: boolean }).mustChangePassword =
        token.mustChangePassword === true;
      return session;
    },
  },
} satisfies NextAuthConfig;
