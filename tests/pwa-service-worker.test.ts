// Service worker behavior tests: public/sw.js is executed in a vm sandbox
// with mocked CacheStorage/fetch/clients, then real fetch events are
// dispatched. Verifies the privacy contract: API/admin/account surfaces are
// NEVER cached, public pages are network-first with bounded offline copies,
// static assets are cache-first, and push still works.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import vm from "node:vm";

const ORIGIN = "https://codenova.test";

class FakeCache {
  store = new Map<string, Response>();
  async add(url: string) {
    const res = new Response(`precached:${url}`, { status: 200 });
    this.store.set(new URL(url, ORIGIN).toString(), res);
  }
  async match(request: Request | string) {
    const key = typeof request === "string" ? new URL(request, ORIGIN).toString() : request.url;
    const hit = this.store.get(key);
    return hit ? hit.clone() : undefined;
  }
  async put(request: Request, response: Response) {
    this.store.set(request.url, response.clone());
  }
  async keys() {
    return [...this.store.keys()].map((url) => new Request(url));
  }
  async delete(request: Request) {
    return this.store.delete(request.url);
  }
}

function loadServiceWorker(fetchImpl: (url: string) => Promise<Response>) {
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const cachesMap = new Map<string, FakeCache>();
  const caches = {
    open: async (name: string) => {
      if (!cachesMap.has(name)) cachesMap.set(name, new FakeCache());
      return cachesMap.get(name)!;
    },
    keys: async () => [...cachesMap.keys()],
    delete: async (name: string) => cachesMap.delete(name),
  };
  const self: Record<string, unknown> = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      const arr = listeners.get(type) ?? [];
      arr.push(fn);
      listeners.set(type, arr);
    },
    skipWaiting: async () => undefined,
    clients: {
      claim: async () => undefined,
      matchAll: async () => [],
      openWindow: vi.fn(async () => undefined),
    },
    registration: { showNotification: vi.fn(async () => undefined) },
  };

  const sandbox: Record<string, unknown> = {
    self,
    caches,
    fetch: (input: string | Request) => fetchImpl(typeof input === "string" ? input : input.url),
    URL,
    Request,
    Response,
    Promise,
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const code = readFileSync(resolve(__dirname, "../public/sw.js"), "utf8");
  vm.runInContext(code, sandbox, { filename: "sw.js" });

  async function dispatchFetch(request: Request): Promise<Response | undefined> {
    let responded: Promise<Response> | undefined;
    const event = {
      request,
      respondWith(p: Promise<Response>) {
        responded = p;
      },
      waitUntil(p: Promise<unknown>) {
        void p.catch(() => undefined);
      },
    };
    for (const fn of listeners.get("fetch") ?? []) fn(event);
    return responded ? responded : undefined;
  }

  async function dispatch(type: string, event: Record<string, unknown> = {}) {
    const waits: Array<Promise<unknown>> = [];
    const evt = {
      ...event,
      waitUntil: (p: Promise<unknown>) => {
        waits.push(p.catch(() => undefined));
      },
    };
    for (const fn of listeners.get(type) ?? []) fn(evt);
    await Promise.all(waits);
  }

  return { dispatchFetch, dispatch, cachesMap, self };
}

const nav = (path: string) =>
  new Request(`${ORIGIN}${path}`, { headers: { accept: "text/html" } });

describe("service worker offline policy", () => {
  it("caches public lesson pages network-first and serves them when offline", async () => {
    let online = true;
    const sw = loadServiceWorker(async (url) => {
      if (!online) throw new Error("offline");
      return new Response(`page:${new URL(url, ORIGIN).pathname}`, { status: 200 });
    });

    await sw.dispatch("install");

    const first = await sw.dispatchFetch(nav("/learn/js-intro/variables"));
    expect(first).toBeDefined();
    expect(await first!.text()).toContain("/learn/js-intro/variables");

    online = false;
    const offlineHit = await sw.dispatchFetch(nav("/learn/js-intro/variables"));
    expect(await offlineHit!.text()).toContain("/learn/js-intro/variables");

    // Never-visited page offline → precached /offline fallback.
    const fallback = await sw.dispatchFetch(nav("/learn/js-intro/functions"));
    expect(await fallback!.text()).toContain("precached:/offline");
  });

  it("never caches private/account/API surfaces, even on successful navigations", async () => {
    const sw = loadServiceWorker(async (url) => new Response(`live:${new URL(url, ORIGIN).pathname}`, { status: 200 }));
    for (const path of ["/dashboard", "/admin/users", "/profile", "/notifications", "/projects"]) {
      const res = await sw.dispatchFetch(nav(path));
      // Private paths get no respondWith → browser default network handling.
      expect(res, path).toBeUndefined();
    }
    const cache = sw.cachesMap.get("codenova-v3");
    const keys = cache ? [...cache.store.keys()] : [];
    expect(keys.some((k) => k.includes("/dashboard"))).toBe(false);
    expect(keys.some((k) => k.includes("/admin"))).toBe(false);
  });

  it("passes API requests straight through (no respondWith, no caching)", async () => {
    const sw = loadServiceWorker(async () => new Response("{}", { status: 200 }));
    const res = await sw.dispatchFetch(new Request(`${ORIGIN}/api/nova`, { method: "GET" }));
    expect(res).toBeUndefined();
    const post = loadServiceWorker(async () => new Response("{}", { status: 200 }));
    expect(await post.dispatchFetch(new Request(`${ORIGIN}/api/progress/sync`, { method: "POST" }))).toBeUndefined();
  });

  it("serves static assets cache-first", async () => {
    let networkHits = 0;
    const sw = loadServiceWorker(async () => {
      networkHits += 1;
      return new Response("asset", { status: 200 });
    });
    const req = () => new Request(`${ORIGIN}/_next/static/chunks/app.js`);
    const first = await sw.dispatchFetch(req());
    expect(await first!.text()).toBe("asset");
    const second = await sw.dispatchFetch(req());
    expect(await second!.text()).toBe("asset");
    expect(networkHits).toBe(1);
  });

  it("never persists responses the origin marks no-store/private", async () => {
    let online = true;
    const sw = loadServiceWorker(async (url) => {
      if (!online) throw new Error("offline");
      return new Response(`page:${new URL(url, ORIGIN).pathname}`, {
        status: 200,
        headers: { "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" },
      });
    });
    await sw.dispatch("install");

    const first = await sw.dispatchFetch(nav("/learn/js-intro/variables"));
    expect(await first!.text()).toContain("/learn/js-intro/variables");

    const cache = sw.cachesMap.get("codenova-v3");
    const keys = cache ? [...cache.store.keys()] : [];
    expect(keys.some((k) => k.includes("/learn/"))).toBe(false);

    // Offline: nothing personalized was stored, so the precached /offline
    // fallback is served instead of a stale personalized shell.
    online = false;
    const fallback = await sw.dispatchFetch(nav("/learn/js-intro/variables"));
    expect(await fallback!.text()).toContain("precached:/offline");
  });

  it("still handles push notifications after the offline upgrade", async () => {
    const sw = loadServiceWorker(async () => new Response("", { status: 200 }));
    await sw.dispatch("push", {
      data: { json: () => ({ title: "سلام", href: "/notifications" }) },
    });
    const showNotification = (sw.self.registration as { showNotification: ReturnType<typeof vi.fn> }).showNotification;
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification.mock.calls[0][0]).toBe("سلام");
  });
});
