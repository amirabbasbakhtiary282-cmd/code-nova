import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";

/**
 * Admin authorization in a real browser against a disposable in-memory
 * database (see playwright.config.ts). Covers direct URL access and direct
 * API access for guests and authenticated normal users. The admin path is
 * covered by tests/admin-access.test.ts with a real database role, because a
 * browser cannot insert a role into the disposable database without a public
 * role-change endpoint (which is intentionally forbidden).
 */

// randomUUID: see flows.spec.ts — parallel browser projects share Date.now().
const uniqueEmail = () => `admin-e2e-${randomUUID()}@example.invalid`;

test("guest hitting /admin directly is redirected to login with a safe callback", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
  // Auth.js stores the callback as an absolute URL; it must point back to /admin.
  const callback = new URL(new URL(page.url()).searchParams.get("callbackUrl") ?? "", "http://x");
  expect(callback.pathname).toBe("/admin");
  await expect(page.getByRole("heading", { name: "ورود" })).toBeVisible();
});

test("guest hitting the admin API directly gets 401 JSON (not an HTML redirect)", async ({ request }) => {
  const response = await request.get("/api/admin/overview");
  expect(response.status()).toBe(401);
  const body = await response.json();
  expect(body.ok).toBe(false);
  expect(body.error).toBe("unauthenticated");
});

test("a normal registered user is denied the admin panel and its modules (403)", async ({ page }) => {
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر عادی");
  await page.getByLabel("ایمیل", { exact: true }).fill(uniqueEmail());
  await page.getByLabel("رمز عبور", { exact: true }).fill("e2e-secret-password");
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  const adminResponse = await page.goto("/admin");
  expect(adminResponse?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "دسترسی محدود" })).toBeVisible();
  // The public UI must not leak admin navigation to a non-admin.
  await expect(page.getByRole("link", { name: "کاربران" })).toHaveCount(0);

  const moduleResponse = await page.goto("/admin/users");
  expect(moduleResponse?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "دسترسی محدود" })).toBeVisible();
});

test("a normal registered user gets 403 JSON from the admin API", async ({ page }) => {
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر عادی api");
  await page.getByLabel("ایمیل", { exact: true }).fill(uniqueEmail());
  await page.getByLabel("رمز عبور", { exact: true }).fill("e2e-secret-password");
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  // page.request shares the logged-in cookie jar of this browser context.
  const response = await page.request.get("/api/admin/overview");
  expect(response.status()).toBe(403);
  const body = await response.json();
  expect(body.ok).toBe(false);
  expect(body.error).toBe("forbidden");
  expect(body.roles).toEqual(["learner"]);
});
