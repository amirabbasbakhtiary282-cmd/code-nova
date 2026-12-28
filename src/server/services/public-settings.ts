// Cached PUBLIC subset of site settings for anonymous rendering.
// Separated from settings.ts so the core service (used by the registration
// gate and tests) never imports next/cache. Invalidate via updateTag(SETTINGS_TAG).
import { unstable_cache } from "next/cache";
import { readPublicSiteSettings, SETTINGS_TAG, type PublicSiteSettings } from "./settings";

const REVALIDATE_SECONDS = 300;

/** Banner + registration flag for the public chrome. Falls back to defaults on error. */
export const getPublicSiteSettings = unstable_cache(
  async (): Promise<PublicSiteSettings> => readPublicSiteSettings(),
  ["public-site-settings-v1"],
  { tags: [SETTINGS_TAG], revalidate: REVALIDATE_SECONDS },
);
