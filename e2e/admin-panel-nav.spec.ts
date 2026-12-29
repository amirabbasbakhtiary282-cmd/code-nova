// Dedicated Super Admin login + permanent «پنل مدیریت» nav link, in a real
// browser against the disposable E2E database (scripts/e2e-seed.ts creates
// the provisioned-style Super Admin: username login + super_admin role,
// usable immediately — there is NO forced password change). Also covers the
// voluntary signed-in password change on a freshly registered account so
// no shared seeded credential is ever mutated across parallel workers.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";
import {
  E2E_NORMAL_USER_EMAIL,
  E2E_NORMAL_USER_PASSWORD,
  E2E_SUPER_ADMIN_EMAIL,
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

async function logout(page: Page) {
  await page.getByRole("button", { name: "خروج" }).first().click();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toBe("/");
}

test("super admin: username login goes straight to the dashboard, panel link persists, logout removes it", async ({ page }) => {
  // Wrong password → suitable Persian error, no panel link.
  await login(page, E2E_SUPER_ADMIN_USERNAME, "definitely-wrong-password");
  await expect(page.getByText("نام کاربری یا ایمیل یا رمز عبور اشتباه است.")).toBeVisible({ timeout: 15_000 });
  await expect(adminLink(page)).toHaveCount(0);

  // Username + password → dashboard directly. No forced change-password
  // redirect, no redirect loop.
  await login(page, E2E_SUPER_ADMIN_USERNAME, E2E_SUPER_ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page).not.toHaveURL(/change-password/);

  // Desktop nav link appears (also after the soft login navigation) and
  // points at /admin.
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

  // Other allowed pages stay reachable without any password-change detour.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(adminLink(page)).toBeVisible();

  // Mobile drawer shows the same link.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await expect(page.locator(".mobile-drawer__link", { hasText: "پنل مدیریت" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });

  // Logout removes the link immediately (full reload to home) and direct
  // /admin access bounces to login.
  await logout(page);
  await expect(adminLink(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ورود", exact: true })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);

  // Email login with the same password brings the link back.
  await login(page, E2E_SUPER_ADMIN_EMAIL, E2E_SUPER_ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(adminLink(page)).toBeVisible();
});

test("voluntary password change works for a signed-in user and rotates the credential", async ({ page }) => {
  const email = `e2e-pwchange-${randomUUID()}@example.invalid`;
  const oldPassword = "e2e-old-password-1";
  const newPassword = "e2e-new-password-2";

  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر تغییر رمز");
  await page.getByLabel("ایمیل", { exact: true }).fill(email);
  await page.getByLabel("رمز عبور", { exact: true }).fill(oldPassword);
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  // Wrong current password → understandable Persian error, session intact.
  await page.goto("/change-password");
  await waitForFormHydration(page);
  await page.getByLabel("رمز عبور فعلی", { exact: true }).fill("not-the-current-password");
  await page.getByLabel("رمز عبور جدید", { exact: true }).fill(newPassword);
  await page.getByLabel("تکرار رمز عبور جدید", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "تغییر رمز عبور", exact: true }).click();
  await expect(page.getByText("رمز عبور فعلی درست نیست.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "خروج" }).first()).toBeVisible();

  // Correct current password → success message, still signed in.
  await page.getByLabel("رمز عبور فعلی", { exact: true }).fill(oldPassword);
  await page.getByRole("button", { name: "تغییر رمز عبور", exact: true }).click();
  await expect(page.getByText("رمز عبور تغییر کرد.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "خروج" }).first()).toBeVisible();

  // Old password no longer works; the new one does.
  await logout(page);
  await login(page, email, oldPassword);
  await expect(page.getByText("نام کاربری یا ایمیل یا رمز عبور اشتباه است.")).toBeVisible({ timeout: 15_000 });
  await login(page, email, newPassword);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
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
