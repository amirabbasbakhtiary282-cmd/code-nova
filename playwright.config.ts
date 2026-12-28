import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, E2E_DB_DIR } from "./e2e/support/e2e-admin";

/**
 * Browser E2E suite. Runs against a production build backed by a disposable
 * embedded PostgreSQL database in ./data/e2e-pglite (DB_DRIVER=pglite is an
 * explicit opt-in, so the production "no DATABASE_URL → fail" guard is not
 * weakened; nothing here can touch the hosted database). Before the server
 * starts, scripts/e2e-seed.ts rebuilds that folder and creates one admin,
 * because the browser cannot grant roles. CI installs the browsers; locally
 * run `npm run e2e:install` once, then `npm run e2e`.
 *
 * Set PLAYWRIGHT_BASE_URL to reuse an already-running server instead of
 * letting Playwright start one.
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command:
          "npm run build && npx tsx --tsconfig tsconfig.json scripts/e2e-seed.ts && npm run start -- -p 3100",
        url: "http://127.0.0.1:3100/",
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        env: {
          DB_DRIVER: "pglite",
          DB_PGLITE_DIR: E2E_DB_DIR,
          E2E_ADMIN_EMAIL,
          E2E_ADMIN_PASSWORD,
          AUTH_SECRET: "playwright-disposable-not-a-real-secret",
          // The suite registers/signs in dozens of disposable accounts from
          // 127.0.0.1 across three browser projects; the production per-IP
          // auth budgets (10 registrations / 30 sign-ins per minute, shared
          // loopback bucket) would intermittently 429 the harness itself.
          // Raised ONLY for this disposable loopback server — production
          // defaults are unchanged (see src/lib/rate-limit.ts).
          AUTH_REGISTER_LIMIT_PER_MINUTE: "1000",
          AUTH_LOGIN_LIMIT_PER_MINUTE: "1000",
          AUTH_URL: "http://127.0.0.1:3100",
          NEXTAUTH_URL: "http://127.0.0.1:3100",
        },
      },
});
