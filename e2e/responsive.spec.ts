import { expect, test } from "@playwright/test";

/**
 * Responsive regression matrix: the app must never scroll horizontally at
 * phone, tablet or desktop widths. Each viewport loads the highest-risk
 * pages (hero with decorative blobs, catalogs, a long-form lesson with
 * code/prose, the lab, and the auth forms) and asserts the document does
 * not overflow the viewport. Overflow is fixed by repairing the offending
 * layout — never by hiding content.
 */
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 600, height: 900 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

const PAGES = [
  { path: "/", label: "homepage" },
  { path: "/courses", label: "course catalog" },
  { path: "/courses/html-basics", label: "course detail" },
  { path: "/learn/html-basics/what-is-html", label: "lesson" },
  { path: "/exercises", label: "exercises" },
  { path: "/lab", label: "lab" },
  { path: "/login", label: "login" },
] as const;

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      innerWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body ? body.scrollWidth : 0,
    };
  });
  // 1px tolerance for sub-pixel rounding.
  expect(overflow.docScrollWidth, `documentElement scrollWidth=${overflow.docScrollWidth}`).toBeLessThanOrEqual(
    overflow.innerWidth + 1,
  );
  expect(overflow.bodyScrollWidth, `body scrollWidth=${overflow.bodyScrollWidth}`).toBeLessThanOrEqual(
    overflow.innerWidth + 1,
  );
}

for (const viewport of VIEWPORTS) {
  test(`no horizontal overflow at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const target of PAGES) {
      await page.goto(target.path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
}
