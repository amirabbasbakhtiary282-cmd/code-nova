import type { Page } from "@playwright/test";

/**
 * Resolves once React has hydrated the page's first form.
 *
 * Until hydration, a form's submit button has no client handler: the browser
 * falls back to a native POST that reloads the same URL and never calls the
 * Server Action. Chromium rarely hits that window, but Firefox and WebKit on the
 * CI runners did, so `goto` + `fill` + `click` could submit too early and the
 * page stayed on /register. React attaches `__reactProps$*` / `__reactFiber$*`
 * keys to every DOM node it has hydrated, which makes this a precise signal.
 */
export async function waitForFormHydration(page: Page): Promise<void> {
  await page.locator("form").first().waitFor({ state: "attached", timeout: 20_000 });
  await page.waitForFunction(
    () => {
      const form = document.querySelector("form");
      return (
        form !== null &&
        Object.keys(form).some((key) => key.startsWith("__reactProps$") || key.startsWith("__reactFiber$"))
      );
    },
    undefined,
    { timeout: 20_000 },
  );
}
