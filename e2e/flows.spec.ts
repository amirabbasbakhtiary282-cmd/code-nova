import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { waitForFormHydration } from "./support/hydration";

/**
 * Critical user flows. Runs in every configured browser project against a
 * disposable in-memory database (see playwright.config.ts) — never against
 * a hosted/production database.
 */

// randomUUID (not Date.now()+Math.random): the same test runs in three
// browser projects at the same millisecond, and a collision would surface
// as a bogus "email already exists" failure instead of a fresh registration.
const uniqueEmail = () => `e2e-${randomUUID()}@example.invalid`;

test("homepage navigation and course search", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.getByRole("link", { name: "دوره‌ها" }).first().click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(page.getByRole("heading", { name: "دوره‌ها" })).toBeVisible();

  await page.getByLabel("جستجو در دوره‌ها").fill("Python");
  await expect(page.getByText("Python از پایه")).toBeVisible();
});

test("guest lesson completion persists across reload (localStorage)", async ({ page }) => {
  await page.goto("/learn/html-basics/what-is-html");
  await page.getByRole("button", { name: "این درس را کامل کردم" }).click();
  await expect(page.getByText("قبلاً کامل شده")).toBeVisible();

  await page.reload();
  await expect(page.getByText("قبلاً کامل شده")).toBeVisible();

  const stored = await page.evaluate(() => window.localStorage.getItem("codenova:progress:v1"));
  expect(stored).toContain("html-basics:what-is-html");
});

test("lesson quiz can be answered and is graded", async ({ page }) => {
  await page.goto("/learn/html-basics/what-is-html");
  const fieldsets = page.locator("fieldset");
  const count = await fieldsets.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    await fieldsets.nth(i).locator("label").first().click();
  }
  await page.getByRole("button", { name: "ثبت پاسخ‌ها" }).click();

  // Either outcome proves the server graded the submission.
  await expect(page.getByRole("button", { name: /تلاش دوباره/ })).toBeVisible();
});

test("protected routes redirect guests to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("registration logs the new user in and opens the dashboard", async ({ page }) => {
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر آزمایشی");
  await page.getByLabel("ایمیل", { exact: true }).fill(uniqueEmail());
  await page.getByLabel("رمز عبور", { exact: true }).fill("e2e-secret-password");
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "داشبورد یادگیری" })).toBeVisible();
  // Server-action auth redirects are client navigations. Verify the session
  // context refreshes too, rather than leaving a guest header until reload.
  await expect(page.getByRole("button", { name: "خروج" }).first()).toBeVisible();
  await expect(page.getByText("خوش آمدی، کاربر آزمایشی", { exact: false })).toBeVisible();
});

test("mobile registration opens the dashboard at the top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill("کاربر موبایل");
  await page.getByLabel("ایمیل", { exact: true }).fill(uniqueEmail());
  await page.getByLabel("رمز عبور", { exact: true }).fill("e2e-secret-password");
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "داشبورد یادگیری" })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("mobile navigation opens, navigates and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await page.getByRole("button", { name: "باز کردن منو" }).click();
  const dialog = page.getByRole("dialog", { name: "منوی ناوبری" });
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await dialog.getByRole("link", { name: "دوره‌ها" }).click();
  await expect(page).toHaveURL(/\/courses$/);
});

test("lab executes JavaScript and persists the draft across reload", async ({ page }) => {
  await page.goto("/lab");

  // Monaco is lazy; wait for its editing surface before typing.
  const editor = page.locator(".monaco-editor textarea").first();
  await editor.waitFor({ state: "attached", timeout: 30_000 });

  await page.getByRole("button", { name: "JavaScript" }).click();
  // Mode switch remounts the workspace: htmlcss renders TWO editors (HTML +
  // CSS), javascript mode renders exactly ONE. Prove the remount finished
  // (a bare textarea-attached wait can still observe the pre-switch editor),
  // then focus the editor's textarea directly and prove Monaco holds focus
  // before typing — clicking the container during mount intermittently lost
  // the keystrokes, so Run executed the template and printed nothing.
  await expect(page.locator(".monaco-editor")).toHaveCount(1, { timeout: 30_000 });
  const textarea = page.locator(".monaco-editor textarea").first();
  await textarea.waitFor({ state: "attached", timeout: 30_000 });
  await textarea.focus();
  await page.waitForFunction(() => document.activeElement?.classList.contains("inputarea") ?? false, undefined, {
    timeout: 15_000,
  });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("console.log('PLAYWRIGHT_LAB_OK')");
  // The editor model must actually contain the typed line before Run reads
  // the buffers — this fails at the typing step instead of at the console.
  await expect(page.locator(".monaco-editor .view-lines").first()).toContainText("PLAYWRIGHT_LAB_OK", {
    timeout: 15_000,
  });

  // Console output renders in <p> elements; scoping to <p> avoids matching
  // the same string inside the editor text itself.
  const consoleLine = page.locator("p", { hasText: "PLAYWRIGHT_LAB_OK" });
  await page.getByRole("button", { name: "اجرای فوری" }).click();
  await expect(consoleLine.first()).toBeVisible({ timeout: 15_000 });

  // Draft autosave is debounced (500ms in lab-client). Wait until the draft
  // is actually persisted in localStorage — under CI load a fixed 1s sleep
  // could elapse before the debounce fired, losing the draft on reload.
  await page.waitForFunction(
    (marker) => {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key?.startsWith("codenova:lab:") && (window.localStorage.getItem(key) ?? "").includes(marker)) {
          return true;
        }
      }
      return false;
    },
    "PLAYWRIGHT_LAB_OK",
    { timeout: 20_000 },
  );
  await page.reload();
  await page.locator(".monaco-editor textarea").first().waitFor({ state: "attached", timeout: 30_000 });
  // After reload the workspace remounts in the default free mode; switch
  // back to JavaScript so the persisted JS draft is the active buffer.
  await page.getByRole("button", { name: "JavaScript" }).click();
  // Same remount proof as above: exactly one editor ⇒ javascript mode active.
  await expect(page.locator(".monaco-editor")).toHaveCount(1, { timeout: 30_000 });
  await page.locator(".monaco-editor textarea").first().waitFor({ state: "attached", timeout: 30_000 });
  await page.getByRole("button", { name: "اجرای فوری" }).click();
  await expect(consoleLine.first()).toBeVisible({ timeout: 15_000 });
});
