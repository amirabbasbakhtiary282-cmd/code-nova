import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./support/e2e-admin";
import { waitForFormHydration } from "./support/hydration";

// Admin content studio (lessons/exercises) in a real browser — CI only;
// browsers can't install in the local sandbox. A disposable draft lesson is
// created per run; the shared seeded lessons are never toggled, so no
// cross-test leakage is possible.

const unique = () => `e2e-studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function signIn(page: Page, email: string, password: string, callbackUrl: string) {
  await page.goto(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  await waitForFormHydration(page);
  await page.getByLabel("ایمیل", { exact: true }).fill(email);
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

async function adminContext(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, "/admin/content/lessons");
  await expect(page).toHaveURL(/\/admin\/content\/lessons/, { timeout: 20_000 });
  return { context, page };
}

test.describe("admin content studio", () => {
  test("a draft lesson becomes visible only while published", async ({ browser }) => {
    const admin = await adminContext(browser);
    const slug = unique();
    const title = `درس آزمایشی ${slug.slice(-6)}`;
    try {
      // Create the draft through the real form (no API shortcuts).
      const createForm = admin.page.locator("#create-lesson-form");
      await createForm.getByLabel("دوره").selectOption("html-basics");
      await createForm.getByRole("textbox", { name: "شناسه درس (slug)" }).fill(slug);
      await createForm.getByRole("textbox", { name: "عنوان درس" }).fill(title);
      await createForm.getByRole("button", { name: "ساخت پیش‌نویس درس" }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "پیش‌نویس درس ساخته شد" })).toBeVisible({ timeout: 15_000 });

      // The draft is listed as «پیش‌نویس» and the public lesson page 404s
      // (desktop table is the visible view; scope to it).
      await admin.page.goto(`/admin/content/lessons?q=${slug}`);
      await expect(admin.page.getByRole("table").getByText(slug)).toBeVisible();
      await expect(admin.page.getByRole("table").getByText("پیش‌نویس").first()).toBeVisible();
      const hiddenResponse = await admin.page.goto(`/learn/html-basics/${slug}`);
      expect(hiddenResponse?.status()).toBe(404);

      // Publish from the editor page with confirmation.
      await admin.page.goto(`/admin/content/lessons/html-basics/${slug}`);
      await admin.page.getByRole("button", { name: "انتشار درس" }).first().click();
      const dialog = admin.page.getByRole("dialog", { name: "انتشار درس" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "انتشار", exact: true }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "درس منتشر شد" })).toBeVisible({ timeout: 15_000 });

      // Now visible publicly.
      const visible = await admin.page.goto(`/learn/html-basics/${slug}`);
      expect(visible?.status()).toBe(200);
      await expect(admin.page.getByText(title).first()).toBeVisible();

      // Unpublish again and confirm it disappears.
      await admin.page.goto(`/admin/content/lessons/html-basics/${slug}`);
      await admin.page.getByRole("button", { name: "لغو انتشار درس" }).first().click();
      const unpublish = admin.page.getByRole("dialog", { name: "لغو انتشار درس" });
      await expect(unpublish).toBeVisible();
      await unpublish.getByRole("button", { name: "لغو انتشار", exact: true }).click();
      await expect(admin.page.getByRole("status").filter({ hasText: "درس از انتشار خارج شد" })).toBeVisible({ timeout: 15_000 });

      const gone = await admin.page.goto(`/learn/html-basics/${slug}`);
      expect(gone?.status()).toBe(404);
    } finally {
      await admin.context.close();
    }
  });

  test("the content hub lists real seeded data and both lists are searchable", async ({ browser }) => {
    const admin = await adminContext(browser);
    try {
      // Hub renders real totals (82 lessons / 164 exercises at seed time).
      await admin.page.goto("/admin/content");
      await expect(admin.page.getByRole("heading", { name: "محتوای آموزشی" })).toBeVisible();

      await admin.page.goto("/admin/content/lessons?q=what-is-html");
      await expect(admin.page.getByRole("table").getByText("what-is-html").first()).toBeVisible();
      await expect(admin.page.getByRole("table").getByRole("link", { name: "ویرایش" }).first()).toBeVisible();

      await admin.page.goto("/admin/content/exercises?q=what-is-html");
      await expect(admin.page.getByRole("table").getByText("what-is-html").first()).toBeVisible();
      await expect(admin.page.getByRole("table").getByRole("link", { name: "ویرایش" }).first()).toBeVisible();
    } finally {
      await admin.context.close();
    }
  });
});
