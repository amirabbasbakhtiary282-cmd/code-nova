import type { NextConfig } from "next";

/**
 * Baseline security headers for every response.
 *
 * CSP note: `unsafe-inline`/`unsafe-eval` remain because Next.js hydration
 * and Monaco rely on inline/bootstrap scripts and (in dev) eval; a nonce
 * based policy is the next step and should be done together with a
 * report-only rollout (see docs/SECURITY.md). What this policy does lock
 * down today: no plugins/objects, no framing by other origins, forms only
 * to self, base-URI fixed, and framed documents (the sandboxed lab/lesson
 * srcDoc previews) restricted to same-origin/self sources.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Dev HMR uses eval; production build does not need it.
  process.env.NODE_ENV === "development" ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  process.env.NODE_ENV === "development" ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // HSTS only makes sense once the deployment is TLS-only (production);
  // sending it from a plain-HTTP dev server is ignored by browsers anyway.
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // Native / driver packages must stay external to the server bundler
  // (Turbopack/webpack) and be required from node_modules:
  //  - pg .................. PostgreSQL pool (node runtime)
  //  - @electric-sql/pglite  embedded PostgreSQL (WASM) for local dev/tests
  //  - better-sqlite3 ...... legacy SQLite driver, kept for rollback/import
  serverExternalPackages: ["pg", "@electric-sql/pglite", "better-sqlite3"],
  // Arena serves the dev preview from a wildcard e2b.app origin; Next blocks
  // those cross-origin dev assets unless the preview hostname is allowed.
  allowedDevOrigins: ["*.e2b.app"],
  experimental: {
    // Required for forbidden()/unauthorized() (admin 403/401 boundaries). Without
    // it those calls throw and the admin layout returns a 500 instead of 403/401.
    authInterrupts: true,
    serverActions: {
      // This exception is limited to dev previews. Production relies on the
      // reverse proxy forwarding its public host as x-forwarded-host.
      allowedOrigins: process.env.NODE_ENV === "development" ? ["*.e2b.app"] : [],
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
