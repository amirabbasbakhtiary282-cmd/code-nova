import { defineConfig, devices } from "@playwright/test";

/**
 * Browser E2E suite. Runs against a production build backed by a disposable
 * in-memory PGlite database (DB_DRIVER=pglite is an explicit opt-in, so the
 * production "no DATABASE_URL → fail" guard is not weakened; nothing here
 * can touch the hosted database). CI installs the browsers; locally run
 * `npm run e2e:install` once, then `npm run e2e`.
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
        command: "npm run build && npm run start -- -p 3100",
        url: "http://127.0.0.1:3100/",
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        env: {
          DB_DRIVER: "pglite",
          DB_PGLITE_DIR: ":memory:",
          AUTH_SECRET: "playwright-disposable-not-a-real-secret",
          AUTH_URL: "http://127.0.0.1:3100",
          NEXTAUTH_URL: "http://127.0.0.1:3100",
        },
      },
});
