"use client";

import dynamic from "next/dynamic";

/**
 * Monaco is self-hosted and loaded only when an editor is actually needed.
 * Explicit workers are important with the App Router bundler: without them
 * Monaco 0.57 tries to resolve its worker as a bare module URL in the browser.
 * Each worker is a separate lazy asset; no CDN or runtime package download is
 * involved, and code execution still happens only in the sandboxed preview.
 */
function configureMonacoWorkers() {
  if (typeof self === "undefined") return;
  self.MonacoEnvironment = {
    getWorker(_workerId, label) {
      const options = { type: "module" } as const;
      switch (label) {
        case "json":
          return new Worker(new URL("../../../node_modules/monaco-editor/esm/vs/language/json/json.worker.js", import.meta.url), options);
        case "css":
        case "scss":
        case "less":
          return new Worker(new URL("../../../node_modules/monaco-editor/esm/vs/language/css/css.worker.js", import.meta.url), options);
        case "html":
        case "handlebars":
        case "razor":
          return new Worker(new URL("../../../node_modules/monaco-editor/esm/vs/language/html/html.worker.js", import.meta.url), options);
        case "typescript":
        case "javascript":
          return new Worker(new URL("../../../node_modules/monaco-editor/esm/vs/language/typescript/ts.worker.js", import.meta.url), options);
        default:
          return new Worker(new URL("../../../node_modules/monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url), options);
      }
    },
  };
}

const MonacoEditor = dynamic(
  async () => {
    const [{ loader, default: Editor }, monaco] = await Promise.all([
      import("@monaco-editor/react"),
      import("monaco-editor"),
    ]);
    configureMonacoWorkers();
    loader.config({ monaco });
    return Editor;
  },
  {
    ssr: false,
    loading: () => <div className="p-4 text-xs text-muted-foreground">در حال بارگذاری ادیتور...</div>,
  },
);

export default MonacoEditor;
