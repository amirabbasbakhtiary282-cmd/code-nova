// CodeNova service worker — push notifications only.
// No fetch handler and no caching on purpose: lesson pages must never be
// served stale, and notification delivery must not hinge on cache state.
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
