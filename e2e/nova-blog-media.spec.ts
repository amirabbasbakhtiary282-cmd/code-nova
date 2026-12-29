import { expect, test } from "@playwright/test";

/**
 * Nova AI hub + Nova Blog media surfaces. Runs against the disposable
 * embedded database (editorial articles are seeded like all content).
 */

test("nova hub lists the six tools and the panel", async ({ page }) => {
  await page.goto("/nova");
  await expect(page.getByRole("heading", { name: "دستیار آموزشی هوشمند کدنوا" })).toBeVisible();
  await expect(page.getByText("Nova Tutor")).toBeVisible();
  await expect(page.getByText("Nova Code")).toBeVisible();
  await expect(page.getByText("Nova Insights")).toBeVisible();
  // The honest engine badge: internal engine, no external-model claim.
  await expect(page.getByText("موتور داخلی CodeNova فعال است")).toBeVisible();
  // Panel modes (including the new super-upgrade tools).
  await expect(page.getByRole("button", { name: "توضیح سه‌سطحی" })).toBeVisible();
  await expect(page.getByRole("button", { name: "جست‌وجو در کدنوا" })).toBeVisible();
  await expect(page.getByRole("button", { name: "پیچیدگی و خوانایی کد" })).toBeVisible();
});

test("nova hub tool deep link preselects the mode", async ({ page }) => {
  await page.goto("/nova?tool=code.complexity#nova-panel");
  await expect(page.getByText("امتیاز خوانایی شفاف")).toBeVisible();
  await expect(page.getByLabel("کد تو")).toBeVisible();
});

test("blog media rail, category filter and article reading experience", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/blog");
  await expect(page.getByRole("heading", { name: "مقالات تحریریهٔ کدنوا" })).toBeVisible();
  await expect(page.getByText("رسانهٔ کدنوا").first()).toBeVisible();

  await page.getByRole("link", { name: "امنیت و حریم خصوصی", exact: true }).click();
  await expect(page).toHaveURL(/category=security/);
  await expect(page.getByRole("heading", { name: /تحریریه — امنیت/ })).toBeVisible();

  await page.goto("/blog/digital-security-basics");
  await expect(page.getByRole("heading", { name: /امنیت دیجیتال برای همه/ })).toBeVisible();
  await expect(page.getByText(/دقیقه مطالعه/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "منابع" })).toBeVisible();
  // Sticky TOC rail (desktop) links to positional heading anchors.
  const toc = page.getByRole("navigation", { name: "فهرست مطالب مقاله" });
  await expect(toc.getByRole("link").first()).toHaveAttribute("href", /^#ch-1$/);
  await expect(page.getByRole("heading", { name: "مقالات مرتبط" })).toBeVisible();
  // Share actions exist (copy link always; native share where supported).
  await expect(page.getByRole("button", { name: "کپی لینک مقاله" })).toBeVisible();
});

test("blog search finds editorial articles", async ({ page }) => {
  await page.goto("/blog?search=PostgreSQL");
  await expect(page.getByRole("link", { name: /انتخاب دیتابیس/ }).first()).toBeVisible();
});
