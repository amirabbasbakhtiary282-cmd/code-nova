// CodeNova service worker — Web Push + conservative offline support.
//
// Hard privacy rules (never cache, never serve from cache):
//   - any /api/* request (auth, progress sync, Nova AI quota data, …)
//   - account/admin surfaces: /admin, /dashboard, /profile, /notifications,
//     /onboarding, /login, /register, /blog/new, /blog/edit, /blog/me,
//     /projects (owner data), /certificates (owner list; verify stays public)
// Public pages (home, courses, lessons, public blog, portfolio, certificate
// verification) are network-first and cached as last-resort offline copies
// ONLY when the origin marks them storable (no `no-store`/`private` —
// Next.js serves personalized dynamic pages with exactly those directives,
// and they must never be persisted). Bounded to MAX_PAGE_ENTRIES. Static
// build assets are cache-first under the same rule.
// Push handlers are unchanged from v1.

// v3: navigation/static caching now respects origin Cache-Control
// (no-store/private responses are never persisted — see isStorable).
// Bumping the version purges every v2 entry on activate.
const CACHE_VERSION = "codenova-v3";
const MAX_PAGE_ENTRIES = 80;
const PRECACHE_URLS = ["/offline"];

const PRIVATE_PREFIXES = [
  "/api/",
  "/admin",
  "/dashboard",
  "/profile",
  "/notifications",
  "/onboarding",
  "/login",
  "/register",
  "/blog/new",
  "/blog/edit",
  "/blog/me",
  "/projects",
  "/certificates",
];

function isPrivatePath(pathname) {
  if (pathname === "/certificates/verify" || pathname.startsWith("/certificates/verify/")) return false;
  return PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function isCacheablePage(pathname) {
  if (isPrivatePath(pathname)) return false;
  return (
    pathname === "/" ||
    pathname === "/offline" ||
    pathname === "/courses" ||
    pathname.startsWith("/courses/") ||
    pathname.startsWith("/learn/") ||
    pathname === "/blog" ||
    pathname.startsWith("/blog/") ||
    pathname === "/exercises" ||
    pathname === "/lab" ||
    pathname === "/path" ||
    pathname === "/portfolio" ||
    pathname.startsWith("/certificates/verify/") ||
    pathname === "/search"
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/fonts/") ||
    /\.(?:css|js|woff2?|ttf|png|jpg|jpeg|svg|webp|ico|webmanifest)$/.test(pathname)
  );
}

async function trimCache(cache) {
  const keys = await cache.keys();
  const pageKeys = keys.filter((key) => {
    try {
      return !isStaticAsset(new URL(key.url).pathname);
    } catch {
      return false;
    }
  });
  let excess = pageKeys.length - MAX_PAGE_ENTRIES;
  for (const key of pageKeys) {
    if (excess <= 0) break;
    await cache.delete(key);
    excess -= 1;
  }
}

// The origin's Cache-Control is authoritative: a response marked
// no-store/private must never be written to Cache Storage, even for public
// pages. (Next.js marks its personalized dynamic pages exactly this way;
// storing them would persist a logged-in user's header identity in the
// browser-profile cache and could serve it after sign-out.)
function isStorable(response) {
  const cc = (response.headers && response.headers.get("cache-control")) || "";
  return !/(?:^|,\s*)(no-store|private)(?:\s|,|$)/i.test(cc);
}

async function handleNavigate(event) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(event.request);
    if (response && response.ok && isStorable(response) && isCacheablePage(new URL(event.request.url).pathname)) {
      await cache.put(event.request, response.clone());
      void trimCache(cache);
    }
    return response;
  } catch {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const offline = await cache.match("/offline");
    if (offline) return offline;
    return Response.redirect("/offline", 302);
  }
}

async function handleStatic(event) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response && response.ok && isStorable(response)) {
    await cache.put(event.request, response.clone());
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (isPrivatePath(url.pathname)) return; // network only, never cached

  const isNavigate = request.mode === "navigate" || (request.headers && request.headers.get("accept") || "").includes("text/html");
  if (isNavigate) {
    event.respondWith(handleNavigate(event));
    return;
  }
  if (isStaticAsset(url.pathname)) {
    event.respondWith(handleStatic(event));
  }
  // Everything else: default network handling (no respondWith).
});

self.addEventListener("push", (event) => {
  let payload = { title: "کدنوا", href: "/notifications" };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed.title === "string") payload = parsed;
    }
  } catch (_) {
    // malformed payloads fall back to the generic notice — never throw inside push
  }
  const href = typeof payload.href === "string" && payload.href.startsWith("/") ? payload.href : "/notifications";
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: "اعلان جدیدی در کدنوا داری؛ برای دیدنش بازش کن.",
      icon: "/images/code-nova-logo.png",
      badge: "/images/code-nova-logo.png",
      data: { href },
      dir: "rtl",
      lang: "fa",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data && event.notification.data.href) || "/notifications";
  const safeHref = typeof href === "string" && href.startsWith("/") ? href : "/notifications";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        const existing = list.find((client) => new URL(client.url).pathname === safeHref);
        if (existing) return existing.focus();
        return self.clients.openWindow(safeHref);
      }),
  );
});
