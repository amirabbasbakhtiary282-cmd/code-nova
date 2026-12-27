/**
 * Normalize Auth.js callback values to a same-origin path. Proxy can supply an
 * internal absolute URL (for example 0.0.0.0 in a dev preview); stripping the
 * origin preserves the intended destination without allowing open redirects.
 *
 * Hardening notes (covered by tests/redirects.test.ts):
 *  - Only the path+query+hash of the parsed URL is ever returned, never an
 *    origin, so `https://evil.example/phish` becomes `/phish` on this origin.
 *  - A pathname that itself begins with `//`, `/\`, or the encoded forms
 *    `/%2f` / `/%5c` would be re-interpreted as a protocol-relative URL
 *    (`//evil.example/x`) if it were handed back verbatim as a Location
 *    header, so any leading run of slash/backslash/encoded-slash segments is
 *    collapsed to a single `/`.
 *  - Non-http(s) schemes (`javascript:`, `data:`, …) fall back.
 */
export function safeCallbackPath(value: string): string {
  const fallback = "/dashboard";
  if (!value.trim() || !URL.canParse(value, "http://codenova.invalid")) return fallback;

  let target: URL;
  try {
    target = new URL(value, "http://codenova.invalid");
  } catch {
    return fallback;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return fallback;

  let path = target.pathname;
  // Collapse `//evil`, `/\evil`, `/%2f%2fevil`, `/%5c%5cevil` (and mixes) at
  // the start of the path into a single leading slash. WHATWG URL parsing
  // already treats a leading `//` in the *input* as a host, but a pathname
  // such as `//evil.example/x` (from `https://anything//evil.example/x`)
  // survives parsing intact and must not be echoed back as-is.
  while (/^[/\\](?:[/\\]|%2f|%5c)/i.test(path)) {
    path = path.replace(/^[/\\](?:[/\\]|%2f|%5c)+/i, "/");
  }
  if (!path.startsWith("/")) path = `/${path}`;

  return `${path}${target.search}${target.hash}`;
}
