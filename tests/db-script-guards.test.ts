// Fix 2 — script environment loading and write-operation safety.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertWritableDriver, loadEnv } from "../scripts/lib/env";

// NODE_ENV is typed read-only by @types/node; tests still need to exercise the
// production branch, so the assignment goes through a mutable view.
const mutableEnv = process.env as Record<string, string | undefined>;

const ENV_KEYS = ["DB_DRIVER", "DATABASE_URL", "NODE_ENV"] as const;
let saved: Record<string, string | undefined> = {};
let tempDir: string | undefined;

beforeEach(() => {
  saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete mutableEnv[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) delete mutableEnv[key];
    else mutableEnv[key] = value;
  }
  delete process.env.CODENOVA_ENV_TEST_FROM_FILE;
  delete process.env.CODENOVA_ENV_TEST_KEEP;
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe("loadEnv", () => {
  it("fills missing variables from .env but never overrides the real environment", () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "codenova-env-"));
    const file = path.join(tempDir, ".env");
    fs.writeFileSync(
      file,
      [
        "CODENOVA_ENV_TEST_KEEP=from-file",
        "CODENOVA_ENV_TEST_FROM_FILE=from-file",
        "CODENOVA_ENV_TEST_MISSING=from-file",
      ].join("\n"),
    );

    process.env.CODENOVA_ENV_TEST_KEEP = "from-platform";
    delete process.env.CODENOVA_ENV_TEST_FROM_FILE;

    const used = loadEnv(file);

    expect(used).toBe(file);
    // Deploy-platform value wins.
    expect(process.env.CODENOVA_ENV_TEST_KEEP).toBe("from-platform");
    // Missing values are filled from the file.
    expect(process.env.CODENOVA_ENV_TEST_FROM_FILE).toBe("from-file");
    delete process.env.CODENOVA_ENV_TEST_MISSING;
  });

  it("tolerates a missing .env file", () => {
    expect(() => loadEnv(path.join(os.tmpdir(), "codenova-no-such-file.env"))).not.toThrow();
  });
});

describe("assertWritableDriver", () => {
  it("refuses the embedded engine when it was only a fallback", () => {
    mutableEnv.NODE_ENV = "development";
    expect(() => assertWritableDriver("apply migrations")).toThrow(/Refusing to apply migrations/);
    expect(() => assertWritableDriver("apply migrations")).toThrow(/DB_DRIVER=pglite/);
  });

  it("allows the embedded engine when it was selected explicitly", () => {
    mutableEnv.NODE_ENV = "development";
    process.env.DB_DRIVER = "pglite";
    expect(assertWritableDriver("apply migrations")).toBe("pglite");
  });

  it("allows a real PostgreSQL target", () => {
    process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/codenova_test";
    expect(assertWritableDriver("seed content")).toBe("postgres");
  });

  it("propagates the production configuration error", () => {
    mutableEnv.NODE_ENV = "production";
    expect(() => assertWritableDriver("apply migrations")).toThrow(/DATABASE_URL is required in production/);
  });
});
