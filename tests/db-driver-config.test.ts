// Fixes 2 and 4 — driver resolution safety and seeding defaults.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DbConfigError, resolveDbDriver, shouldAutoMigrate, shouldAutoSeed } from "@/db/pg";

const ENV_KEYS = ["DB_DRIVER", "DATABASE_URL", "NODE_ENV", "DB_AUTO_SEED", "DB_AUTO_MIGRATE"] as const;

// NODE_ENV is typed read-only by @types/node; the tests need to exercise the
// production branch, so assignments go through a mutable view.
const mutableEnv = process.env as Record<string, string | undefined>;

let saved: Record<string, string | undefined> = {};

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
});

describe("driver resolution", () => {
  it("selects postgres for a PostgreSQL DATABASE_URL", () => {
    process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:5432/codenova";
    expect(resolveDbDriver()).toBe("postgres");
  });

  it("falls back to the embedded engine outside production", () => {
    mutableEnv.NODE_ENV = "development";
    expect(resolveDbDriver()).toBe("pglite");
  });

  it("never falls back to the embedded engine in production", () => {
    mutableEnv.NODE_ENV = "production";
    expect(() => resolveDbDriver()).toThrow(DbConfigError);
    expect(() => resolveDbDriver()).toThrow(/DATABASE_URL is required in production/);
  });

  it("still honours an explicit DB_DRIVER=pglite in production", () => {
    mutableEnv.NODE_ENV = "production";
    process.env.DB_DRIVER = "pglite";
    expect(resolveDbDriver()).toBe("pglite");
  });

  it("rejects a MySQL DATABASE_URL instead of silently switching engine", () => {
    process.env.DATABASE_URL = "mysql://u:p@localhost:3306/codenova";
    expect(() => resolveDbDriver()).toThrow(/must be a PostgreSQL connection string/);
  });

  it("rejects an unknown DB_DRIVER", () => {
    process.env.DB_DRIVER = "oracle";
    expect(() => resolveDbDriver()).toThrow(/not supported/);
  });

  it("DB_DRIVER=auto behaves like the default resolution", () => {
    process.env.DB_DRIVER = "auto";
    mutableEnv.NODE_ENV = "development";
    expect(resolveDbDriver()).toBe("pglite");
  });
});

describe("automatic seeding", () => {
  it("is OFF for PostgreSQL — a request must never start a 256-row upsert", () => {
    expect(shouldAutoSeed("postgres")).toBe(false);
  });

  it("is ON for the embedded engine (unchanged local development behaviour)", () => {
    expect(shouldAutoSeed("pglite")).toBe(true);
  });

  it("can be overridden explicitly in both directions", () => {
    process.env.DB_AUTO_SEED = "true";
    expect(shouldAutoSeed("postgres")).toBe(true);
    process.env.DB_AUTO_SEED = "false";
    expect(shouldAutoSeed("pglite")).toBe(false);
  });
});

describe("automatic migration", () => {
  it("runs for the embedded engine", () => {
    expect(shouldAutoMigrate("pglite")).toBe(true);
  });

  it("is off for PostgreSQL in production unless requested", () => {
    mutableEnv.NODE_ENV = "production";
    expect(shouldAutoMigrate("postgres")).toBe(false);
    process.env.DB_AUTO_MIGRATE = "true";
    expect(shouldAutoMigrate("postgres")).toBe(true);
  });
});
