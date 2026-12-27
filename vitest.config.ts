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
    // Shared-database mode (TEST_DATABASE_URL set — the CI PostgreSQL
    // service job): every file runs against ONE database, so parallel
    // files race each other. A file that truncates in beforeAll (the
    // SQLite→PostgreSQL import test, auth-registration) can then see rows
    // inserted by another worker mid-test and fail nondeterministically
    // ("target already contains 2 user(s)" — observed flaking in CI on
    // the push run while the identical PR run passed). Run files
    // sequentially in that mode; embedded mode keeps a pristine
    // per-file in-memory database and full parallelism.
    fileParallelism: !process.env.TEST_DATABASE_URL?.trim(),
    setupFiles: ["tests/setup.ts"],
  },
});
