"use client";

import dynamic from "next/dynamic";

/**
 * Monaco editor, self-hosted.
 *
 * `@monaco-editor/react`'s default loader fetches Monaco from the jsDelivr
 * CDN at runtime (`https://cdn.jsdelivr.net/npm/monaco-editor@…/min/vs`).
 * The production CSP (`script-src 'self' …` in next.config.ts) blocks that
 * cross-origin script, so the editor never mounted and `.monaco-editor`
 * never appeared in the DOM — this timed out the lab e2e test in every
 * browser and silently broke the homepage demo in production.
 *
 * Fix: configure the loader with the locally bundled `monaco-editor`
 * package. No CDN request, no CSP exception, works offline. The dynamic
 * import keeps Monaco in a lazy chunk that only loads on routes that
 * actually render an editor (lab, homepage demo).
 *
 * Web workers are intentionally not configured: Monaco falls back to the
 * main thread for tokenization/background checks, which is fine for a
 * teaching editor (code execution happens in the sandboxed preview
 * iframe, not in Monaco workers).
 */
const MonacoEditor = dynamic(
  async () => {
    const [{ loader, default: Editor }, monaco] = await Promise.all([
      import("@monaco-editor/react"),
      import("monaco-editor"),
    ]);
    loader.config({ monaco });
    return Editor;
  },
  {
    ssr: false,
    loading: () => (
      <div className="p-4 text-xs text-muted-foreground">در حال بارگذاری ادیتور...</div>
    ),
  },
);

export default MonacoEditor;
