import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";

/**
 * Super Upgrade 2 surfaces: daily missions on the learner dashboard and
 * the global-search → Nova handoff (query prefilled, never auto-sent).
 */

test("new learner dashboard shows today's missions from real progress", async ({ page }) => {
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر مأموریت");
  await page.getByLabel("ایمیل", { exact: true }).fill(`e2e-mission-${randomUUID()}@example.invalid`);
  await page.getByLabel("رمز عبور", { exact: true }).fill("e2e-secret-password");
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "مأموریت‌های امروز" })).toBeVisible();
  await expect(page.getByText("یک درس را کامل کن")).toBeVisible();
  await expect(page.getByText(/پیشنهاد بعدی/).first()).toBeVisible();
});

test("global search hands the query to Nova search prefilled", async ({ page }) => {
  // Land directly on the results URL: the handoff card is server-rendered
  // from the query, and form submission itself is plain GET navigation.
  await page.goto(`/search?q=${encodeURIComponent("حلقه")}`);

  await expect(page.getByRole("heading", { name: "پاسخ دقیق را از Nova AI بگیر" })).toBeVisible();
  await page.getByRole("link", { name: "پرسش از Nova" }).click();

  await expect(page).toHaveURL(/\/nova\?tool=tutor\.search&q=/);
  await expect(page.locator('textarea[aria-label="چیزی که دنبالش هستی"]')).toHaveValue("حلقه");
});
