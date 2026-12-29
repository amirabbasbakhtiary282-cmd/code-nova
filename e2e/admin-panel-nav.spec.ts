// Dedicated Super Admin login + permanent «پنل مدیریت» nav link, in a real
// browser against the disposable E2E database (scripts/e2e-seed.ts creates
// the provisioned-style Super Admin: username login, super_admin role,
// forced first-login password change pending — plus an ordinary learner).
//
// The stateful flow (forced password change) lives in ONE test so parallel
// workers cannot race it; that test is retry-safe: on a retry the initial
// password no longer works, so it falls back to the already-changed one.
import { expect, test, type Page } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";
import {
  E2E_NORMAL_USER_EMAIL,
  E2E_NORMAL_USER_PASSWORD,
  E2E_SUPER_ADMIN_EMAIL,
  E2E_SUPER_ADMIN_NEW_PASSWORD,
  E2E_SUPER_ADMIN_PASSWORD,
  E2E_SUPER_ADMIN_USERNAME,
} from "./support/e2e-admin";

const adminLink = (page: Page) => page.getByRole("link", { name: "پنل مدیریت", exact: true });

async function login(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await waitForFormHydration(page);
  await page.getByLabel("نام کاربری یا ایمیل", { exact: true }).fill(identifier);
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

test("super admin: wrong password, forced change, permanent panel link, logout, email login", async ({ page }) => {
  // Wrong password → suitable Persian error, no panel link.
  await login(page, E2E_SUPER_ADMIN_USERNAME, "definitely-wrong-password");
  await expect(page.getByText("نام کاربری یا ایمیل یا رمز عبور اشتباه است.")).toBeVisible({ timeout: 15_000 });
  await expect(adminLink(page)).toHaveCount(0);

  // Username + initial password. First run: forced to /change-password.
  // Retry (already changed): initial fails, fall back to the new password.
  await login(page, E2E_SUPER_ADMIN_USERNAME, E2E_SUPER_ADMIN_PASSWORD);
  const landed = await page
    .waitForURL(/\/(change-password|dashboard)/, { timeout: 20_000 })
    .then(() => "ok" as const)
    .catch(() => "failed" as const);

  if (landed === "failed") {
    await login(page, E2E_SUPER_ADMIN_USERNAME, E2E_SUPER_ADMIN_NEW_PASSWORD);
  } else if (page.url().includes("/change-password")) {
    // While the change is pending there is no admin access and no panel link.
    await expect(adminLink(page)).toHaveCount(0);
    await waitForFormHydration(page);
    await page.getByLabel("رمز عبور فعلی", { exact: true }).fill(E2E_SUPER_ADMIN_PASSWORD);
    await page.getByLabel("رمز عبور جدید", { exact: true }).fill(E2E_SUPER_ADMIN_NEW_PASSWORD);
    await page.getByLabel("تکرار رمز عبور جدید", { exact: true }).fill(E2E_SUPER_ADMIN_NEW_PASSWORD);
    await page.getByRole("button", { name: "تغییر رمز عبور", exact: true }).click();
    await expect(page).toHaveURL(/passwordChanged=1/, { timeout: 20_000 });
    await expect(page.getByText("رمز عبور تغییر کرد")).toBeVisible();

    await login(page, E2E_SUPER_ADMIN_USERNAME, E2E_SUPER_ADMIN_NEW_PASSWORD);
  }

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  // Desktop nav link appears and points at /admin.
  await expect(adminLink(page)).toBeVisible();
  await expect(adminLink(page)).toHaveAttribute("href", "/admin");

  // Persists across refresh and navigation.
  await page.reload();
  await expect(adminLink(page)).toBeVisible();
  await page.goto("/courses");
  await expect(adminLink(page)).toBeVisible();

  // The link really opens the panel.
  await adminLink(page).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator('aside[aria-label="ناوبری پنل مدیریت"]')).toBeVisible();

  // Mobile drawer shows the same link.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await expect(page.locator(".mobile-drawer__link", { hasText: "پنل مدیریت" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });

  // Logout removes the link immediately (full reload to home).
  await page.getByRole("button", { name: "خروج" }).first().click();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toBe("/");
  await expect(adminLink(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ورود", exact: true })).toBeVisible();

  // Direct /admin after logout bounces to login.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);

  // Email login with the changed password brings the link back.
  await login(page, E2E_SUPER_ADMIN_EMAIL, E2E_SUPER_ADMIN_NEW_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(adminLink(page)).toBeVisible();
});

test("normal user: no panel link on desktop or mobile, /admin and admin API denied server-side", async ({ page }) => {
  await login(page, E2E_NORMAL_USER_EMAIL, E2E_NORMAL_USER_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(adminLink(page)).toHaveCount(0);

  const adminResponse = await page.goto("/admin");
  expect(adminResponse?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "دسترسی محدود" })).toBeVisible();
  await expect(adminLink(page)).toHaveCount(0);

  // Server-side API authorization: JSON 403, and no sensitive fields leak.
  const apiResponse = await page.request.get("/api/admin/overview");
  expect(apiResponse.status()).toBe(403);
  const body = await apiResponse.json();
  expect(body.ok).toBe(false);
  expect(body.error).toBe("forbidden");
  expect(JSON.stringify(body)).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);

  // Mobile drawer must not offer the panel either.
  await page.goto("/dashboard");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await expect(page.locator(".mobile-drawer__link", { hasText: "پنل مدیریت" })).toHaveCount(0);
});

test("guest: admin API returns 401 JSON and the login page offers no panel link", async ({ page, request }) => {
  const response = await request.get("/api/admin/overview");
  expect(response.status()).toBe(401);
  const body = await response.json();
  expect(body.ok).toBe(false);
  expect(body.error).toBe("unauthenticated");

  await page.goto("/login");
  await expect(page.getByLabel("نام کاربری یا ایمیل", { exact: true })).toBeVisible();
  await expect(adminLink(page)).toHaveCount(0);
});
