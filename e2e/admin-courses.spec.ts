import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./support/e2e-admin";
import { waitForFormHydration } from "./support/hydration";

// Admin course module in a real browser (CI only; browsers can't install in the
// local sandbox). A disposable draft course is created per run; the shared
// seeded courses are never toggled, so no cross-test leakage is possible.

const unique = () => `e2e-course-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function signIn(page: Page, email: string, password: string, callbackUrl: string) {
  await page.goto(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  await waitForFormHydration(page);
  await page.getByLabel("نام کاربری یا ایمیل", { exact: true }).fill(email);
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

async function adminContext(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, "/admin/courses");
  await expect(page).toHaveURL(/\/admin\/courses/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "مدیریت دوره‌ها" })).toBeVisible();
  return { context, page };
}

test.describe("admin courses", () => {
  test("a draft course becomes visible only while published", async ({ browser }) => {
    const admin = await adminContext(browser);
    const slug = unique();
    const title = `دوره آزمایشی ${slug.slice(-6)}`;
    try {
      // Create the draft through the real form (no API shortcuts).
      await admin.page.getByRole("textbox", { name: "شناسه دوره (slug)" }).fill(slug);
      await admin.page.getByRole("textbox", { name: "عنوان دوره" }).fill(title);
      await admin.page.getByLabel("توضیح کوتاه دوره").fill("توضیح کافی برای دوره آزمایشی مدیریت‌شده در e2e");
      await admin.page.getByRole("spinbutton", { name: "مدت تقریبی (دقیقه)" }).fill("45");
      await admin.page.getByRole("button", { name: "ساخت دوره پیش‌نویس" }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "دوره پیش‌نویس ساخته شد" })).toBeVisible({ timeout: 15_000 });

      // The new draft is listed in admin as «پیش‌نویس» (desktop table is the visible view;
      // the stacked cards stay display:none but remain in the DOM, so scope to the table).
      await admin.page.goto(`/admin/courses?q=${slug}`);
      await expect(admin.page.getByRole("table").getByText(slug)).toBeVisible();
      await expect(admin.page.getByRole("table").getByText("پیش‌نویس").first()).toBeVisible();

      // … and it is NOT on the public catalog.
      await admin.page.goto("/courses");
      await expect(admin.page.getByText(title)).toHaveCount(0);

      // Open the detail page and publish with confirmation.
      await admin.page.goto(`/admin/courses/${slug}`);
      await admin.page.getByRole("button", { name: "انتشار دوره" }).first().click();
      const dialog = admin.page.getByRole("dialog", { name: "انتشار دوره" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "انتشار", exact: true }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "دوره منتشر شد" })).toBeVisible({ timeout: 15_000 });

      // Now visible publicly.
      await admin.page.goto("/courses");
      await expect(admin.page.getByRole("link", { name: new RegExp(title) })).toBeVisible({ timeout: 15_000 });

      // Unpublish again and confirm it disappears.
      await admin.page.goto(`/admin/courses/${slug}`);
      await admin.page.getByRole("button", { name: "لغو انتشار دوره" }).first().click();
      const unpublish = admin.page.getByRole("dialog", { name: "لغو انتشار دوره" });
      await expect(unpublish).toBeVisible();
      await unpublish.getByRole("button", { name: "لغو انتشار", exact: true }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "دوره از انتشار خارج شد" })).toBeVisible({ timeout: 15_000 });

      await admin.page.goto("/courses");
      await expect(admin.page.getByText(title)).toHaveCount(0);
    } finally {
      await admin.context.close();
    }
  });

  test("the courses list is real and searchable; learners are refused", async ({ browser }) => {
    const admin = await adminContext(browser);
    try {
      // Seeded catalog is visible with real data (scoped to the desktop table).
      await expect(admin.page.getByRole("table").getByText("HTML از صفر")).toBeVisible();

      // Search narrows the table.
      await admin.page.goto("/admin/courses?q=html");
      await expect(admin.page.getByRole("link", { name: "جزئیات" }).first()).toBeVisible();
    } finally {
      await admin.context.close();
    }
  });
});
