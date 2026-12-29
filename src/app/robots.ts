import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.AUTH_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Private/authenticated and machine-only surfaces stay out of the index.
        disallow: [
          "/admin",
          "/api/",
          "/dashboard",
          "/profile",
          "/projects",
          "/portfolio",
          "/notifications",
          "/onboarding",
          "/blog/new",
          "/blog/edit",
          "/blog/me",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
