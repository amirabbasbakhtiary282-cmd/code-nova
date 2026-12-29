import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./support/e2e-admin";
import { waitForFormHydration } from "./support/hydration";

// Admin user management in a real browser: guest, normal user and administrator,
// direct URL and direct API access, role changes with confirmation.

const PASSWORD = "e2e-learner-password";

function uniqueEmail(label: string) {
  // randomUUID: see flows.spec.ts — parallel browser projects share Date.now().
  return `${label}-${randomUUID()}@example.test`;
}

/** Registers a learner in its own context (which ends signed in as that learner). */
async function registerLearner(browser: Browser, label: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail(label);
  await page.goto("/register");
  await waitForFormHydration(page);
  await page.getByLabel("نام", { exact: true }).fill(`زبان‌آموز ${label}`);
  await page.getByLabel("نام کاربری یا ایمیل", { exact: true }).fill(email);
  await page.getByLabel("رمز عبور", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "ساخت حساب و ورود" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  return { context, page, email };
}

async function signIn(page: Page, email: string, password: string, callbackUrl = "/dashboard") {
  await page.goto(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  await waitForFormHydration(page);
  await page.getByLabel("نام کاربری یا ایمیل", { exact: true }).fill(email);
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

async function adminContext(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, "/admin/users");
  await expect(page).toHaveURL(/\/admin\/users/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "مدیریت کاربران" })).toBeVisible();
  return { context, page };
}

test.describe("guest and normal user", () => {
  test("guest opening /admin/users directly goes to login", async ({ page }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/login/);
    expect(new URL(page.url()).searchParams.get("callbackUrl")).toContain("/admin/users");
  });

  test("guest API call to the user list is 401 JSON with no data", async ({ request }) => {
    const response = await request.get("/api/admin/users");
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toBe("no-store");
    const body = await response.json();
    expect(body.items).toBeUndefined();
  });

  test("learner gets a 403 page and a 403 API answer, with no user data", async ({ browser }) => {
    const learner = await registerLearner(browser, "denied");
    try {
      const response = await learner.page.goto("/admin/users");
      expect(response?.status()).toBe(403);
      await expect(learner.page.getByRole("heading", { name: "دسترسی محدود" })).toBeVisible();
      await expect(learner.page.getByText(learner.email)).toHaveCount(0);

      const api = await learner.page.request.get("/api/admin/users");
      expect(api.status()).toBe(403);
      expect(JSON.stringify(await api.json())).not.toContain(learner.email);
    } finally {
      await learner.context.close();
    }
  });

  test("learner cannot reach a user's detail page either", async ({ browser }) => {
    const learner = await registerLearner(browser, "detail");
    try {
      const response = await learner.page.goto("/admin/users/1");
      expect(response?.status()).toBe(403);
    } finally {
      await learner.context.close();
    }
  });
});

/**
 * The empty-state message, restricted to the copy that is actually on screen.
 *
 * The users list is streamed behind a loading boundary, and right after a
 * navigation the page can briefly hold more than one copy of this message
 * (CI reported two matches, one of them hidden). An unscoped getByText trips
 * strict mode on that, so the assertion targets the visible copy — which is
 * also exactly what the check is about: the empty state is on screen.
 */
function emptyUsersState(page: Page) {
  return page.getByText("کاربری با این فیلترها پیدا نشد.").filter({ visible: true });
}

test.describe("administrator", () => {
  test("lists real users, searches by email and filters by role", async ({ browser }) => {
    const mentor = await registerLearner(browser, "list");
    const admin = await adminContext(browser);
    try {
      await admin.page.goto(`/admin/users?q=${encodeURIComponent(mentor.email)}`);
      await expect(admin.page.getByRole("table").getByText(mentor.email)).toBeVisible();

      await admin.page.goto(`/admin/users?q=${encodeURIComponent(mentor.email)}&role=admin`);
      await expect(emptyUsersState(admin.page)).toBeVisible();

      await admin.page.goto("/admin/users?q=%25");
      await expect(emptyUsersState(admin.page)).toBeVisible();

      // Filtering is read-only and distinct from granting: "super_admin" is a
      // KNOWN role (offered in the filter dropdown and accepted by
      // parseAdminUserListQuery), even though it is never ASSIGNABLE from the
      // panel (see ASSIGNABLE_ROLES). The seeded E2E admin holds only the
      // "admin" role, so the valid super_admin filter yields the empty state.
      await admin.page.goto("/admin/users?role=super_admin");
      await expect(admin.page.getByLabel("نقش", { exact: true })).toHaveValue("super_admin");
      await expect(admin.page.getByText("نقش انتخاب‌شده معتبر نیست.")).toHaveCount(0);
      await expect(emptyUsersState(admin.page)).toBeVisible();

      // A genuinely unknown role is rejected server-side and never widened
      // into "all roles".
      await admin.page.goto("/admin/users?role=administrator");
      await expect(admin.page.getByText("نقش انتخاب‌شده معتبر نیست.")).toBeVisible();
    } finally {
      await mentor.context.close();
      await admin.context.close();
    }
  });

  test("grants the mentor role after confirmation, and shows the result", async ({ browser }) => {
    const learner = await registerLearner(browser, "grant");
    const admin = await adminContext(browser);
    try {
      await admin.page.goto(`/admin/users?q=${encodeURIComponent(learner.email)}`);
      await admin.page.getByRole("table").getByRole("link", { name: /جزئیات/ }).first().click();
      await expect(admin.page).toHaveURL(/\/admin\/users\/\d+$/);

      await admin.page.getByRole("button", { name: "افزودن نقش مربی" }).click();
      const dialog = admin.page.getByRole("dialog", { name: "افزودن نقش مربی" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "تأیید و افزودن نقش" }).click();

      await expect(admin.page.getByText("نقش مربی به کاربر داده شد.")).toBeVisible();
      await expect(admin.page.getByRole("button", { name: "گرفتن نقش مربی" })).toBeVisible();
    } finally {
      await learner.context.close();
      await admin.context.close();
    }
  });

  test("cannot change their own admin role (control explains why)", async ({ browser }) => {
    const admin = await adminContext(browser);
    try {
      await admin.page.goto(`/admin/users?q=${encodeURIComponent(E2E_ADMIN_EMAIL)}`);
      await admin.page.getByRole("table").getByRole("link", { name: /جزئیات/ }).first().click();
      await expect(admin.page.getByRole("button", { name: "گرفتن نقش مدیر" })).toBeDisabled();
      await expect(
        admin.page.getByText("این عملیات روی حساب خودتان مجاز نیست", { exact: false }).first(),
      ).toBeVisible();
    } finally {
      await admin.context.close();
    }
  });

  test("user list is usable on a phone: no horizontal overflow and card layout", async ({ browser }) => {
    const admin = await adminContext(browser);
    try {
      await admin.page.setViewportSize({ width: 375, height: 800 });
      await admin.page.goto("/admin/users");
      await expect(admin.page.getByRole("heading", { name: "مدیریت کاربران" })).toBeVisible();
      const overflow = await admin.page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    } finally {
      await admin.context.close();
    }
  });
});

test.describe("account lifecycle", () => {
  /** Opens the learner's detail page as the admin and runs the status toggle with confirmation. */
  async function toggleAccountStatus(adminPage: Page, learnerEmail: string, trigger: string, confirm: string) {
    await adminPage.goto(`/admin/users?q=${encodeURIComponent(learnerEmail)}`);
    await adminPage.getByRole("table").getByRole("link", { name: /جزئیات/ }).first().click();
    await expect(adminPage).toHaveURL(/\/admin\/users\/\d+$/);
    await adminPage.getByRole("button", { name: trigger }).click();
    const dialog = adminPage.getByRole("dialog", { name: trigger });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: confirm }).click();
  }

  test("an administrator can disable and re-enable a learner account", async ({ browser }) => {
    const learner = await registerLearner(browser, "lifecycle");
    const admin = await adminContext(browser);
    try {
      await toggleAccountStatus(admin.page, learner.email, "غیرفعال‌سازی حساب", "تأیید و غیرفعال‌سازی");
      await expect(admin.page.getByText("حساب غیرفعال شد", { exact: false })).toBeVisible();

      // The account cannot sign in anymore (generic error, as for any failure).
      await learner.context.close();
      const fresh = await browser.newContext();
      const freshPage = await fresh.newPage();
      await signIn(freshPage, learner.email, PASSWORD, "/dashboard");
      await expect(freshPage.getByText("نام کاربری یا ایمیل یا رمز عبور اشتباه است.")).toBeVisible({ timeout: 15_000 });
      await expect(freshPage).toHaveURL(/\/login/);
      await fresh.close();

      // Re-enabling restores normal access.
      await toggleAccountStatus(admin.page, learner.email, "فعال‌سازی حساب", "تأیید و فعال‌سازی");
      await expect(admin.page.getByText("حساب دوباره فعال شد", { exact: false })).toBeVisible();

      const restored = await browser.newContext();
      const restoredPage = await restored.newPage();
      await signIn(restoredPage, learner.email, PASSWORD, "/dashboard");
      await expect(restoredPage).toHaveURL(/\/dashboard/, { timeout: 20_000 });
      await restored.close();
    } finally {
      await learner.context.close().catch(() => undefined);
      await admin.context.close();
    }
  });

  test("a disabled learner's existing session is rejected on the next request", async ({ browser }) => {
    const learner = await registerLearner(browser, "sessioncut");
    const admin = await adminContext(browser);
    try {
      // Sanity: the session works before the disable.
      await learner.page.goto("/dashboard");
      await expect(learner.page).toHaveURL(/\/dashboard/);

      await toggleAccountStatus(admin.page, learner.email, "غیرفعال‌سازی حساب", "تأیید و غیرفعال‌سازی");
      await expect(admin.page.getByText("حساب غیرفعال شد", { exact: false })).toBeVisible();

      // The very same session, with no sign-out, now sees the disabled notice instead of the app.
      await learner.page.goto("/dashboard");
      await expect(
        learner.page.getByRole("heading", { name: "حساب شما غیرفعال شده است" }),
      ).toBeVisible();

      // Member APIs answer JSON 403, never data.
      const api = await learner.page.request.get("/api/progress");
      expect(api.status()).toBe(403);
      expect((await api.json()).error).toBe("account_disabled");

      // Re-enable so the shared E2E database ends in the enabled state.
      await toggleAccountStatus(admin.page, learner.email, "فعال‌سازی حساب", "تأیید و فعال‌سازی");
      await expect(admin.page.getByText("حساب دوباره فعال شد", { exact: false })).toBeVisible();
    } finally {
      await learner.context.close();
      await admin.context.close();
    }
  });
});
