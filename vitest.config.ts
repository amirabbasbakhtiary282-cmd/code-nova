import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Forks: each test file is a fresh process; tests/setup.ts gives it its
    // own pristine SQLite file (migrate + seed from content, like production).
    pool: "forks",
    setupFiles: ["tests/setup.ts"],
  },
});
