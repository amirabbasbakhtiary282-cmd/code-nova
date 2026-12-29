import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { AnnouncementBanner } from "@/components/ui/announcement-banner";
import { getPublicSiteSettings } from "@/server/services/public-settings";
import { canSeeAdminPanel } from "@/server/authz/session";
import { isNovaVerseEnabled } from "@/features/novaverse/config";
import "./globals.css";
import "./design-system.css";

// Fonts are self-hosted from /public/fonts (copied from @fontsource packages
// by scripts/copy-fonts.mjs), so the product does not depend on a font CDN.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080d1a",
};

export const metadata: Metadata = {
  title: {
    default: "کدنوا | یادگیری برنامه‌نویسی به فارسی",
    template: "%s | کدنوا",
  },
  description: "پلتفرم تعاملی یادگیری برنامه‌نویسی برای فارسی‌زبانان",
  icons: { icon: "/images/code-nova-logo.png", apple: "/images/code-nova-logo.png" },
  manifest: "/manifest.webmanifest",
};

const themeScript = `(function(){try{var saved=localStorage.getItem('codenova:theme');var theme=saved==='light'||saved==='dark'?saved:(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Public subset only — never throws; falls back to defaults when the DB is
  // unreachable so the public chrome never renders an error page.
  const { announcementBanner } = await getPublicSiteSettings();
  // Permanent «پنل مدیریت» nav link: decided server-side from the verified
  // session + fresh DB roles (see canSeeAdminPanel). The client header only
  // renders the boolean; /admin itself still enforces authorization.
  const canAccessAdmin = await canSeeAdminPanel();
  return (
    <html lang="fa" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preload" href="/fonts/vazirmatn-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/vazirmatn-latin-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="bg-background text-foreground antialiased [font-family:var(--font-sans)]">
        <Providers>
          <a href="#main-content" className="skip-link">پرش به محتوای اصلی</a>
          <ScrollProgress />
          <AnnouncementBanner text={announcementBanner} />
          <Header canAccessAdmin={canAccessAdmin} novaVerseEnabled={isNovaVerseEnabled()} />
          <div id="main-content">{children}</div>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
