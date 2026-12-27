// Fix 8 — the test suite must refuse to run against the user's Aiven database.
import { describe, expect, it } from "vitest";
import {
  assertSafeTestDatabaseUrl,
  FORBIDDEN_TEST_DB_HOSTS,
  UnsafeTestDatabaseError,
} from "./helpers/test-database";

describe("TEST_DATABASE_URL guard", () => {
  it("blocks Aiven hostnames", () => {
    expect(() =>
      assertSafeTestDatabaseUrl("postgresql://avnadmin:pw@pg-1f2e3d-codenova.a.aivencloud.com:23456/defaultdb"),
    ).toThrow(UnsafeTestDatabaseError);
    expect(() => assertSafeTestDatabaseUrl("postgresql://u:p@aivencloud.com:5432/db")).toThrow(
      /Refusing to run the test suite/,
    );
    expect(() => assertSafeTestDatabaseUrl("postgresql://u:p@pg.aiven.io:5432/db")).toThrow(
      UnsafeTestDatabaseError,
    );
  });

  it("blocks them regardless of query parameters, case or credentials", () => {
    expect(() =>
      assertSafeTestDatabaseUrl("postgresql://u:p@PG-ABC.AIVENCLOUD.COM:23456/defaultdb?sslmode=require"),
    ).toThrow(UnsafeTestDatabaseError);
  });

  it("allows the embedded engine (no URL) and local/CI scratch servers", () => {
    expect(() => assertSafeTestDatabaseUrl(undefined)).not.toThrow();
    expect(() => assertSafeTestDatabaseUrl("")).not.toThrow();
    expect(() => assertSafeTestDatabaseUrl("   ")).not.toThrow();
    expect(() => assertSafeTestDatabaseUrl("postgresql://postgres:postgres@localhost:5432/codenova_test")).not.toThrow();
    expect(() => assertSafeTestDatabaseUrl("postgresql://postgres:postgres@127.0.0.1:5432/codenova_test")).not.toThrow();
    expect(() => assertSafeTestDatabaseUrl("postgresql://postgres:postgres@postgres:5432/codenova_test")).not.toThrow();
  });

  it("does not accept a hostname that merely looks like the forbidden suffix", () => {
    expect(() =>
      assertSafeTestDatabaseUrl("postgresql://u:p@not-aivencloud.com.example.test:5432/db"),
    ).not.toThrow();
  });

  it("refuses an unparseable URL", () => {
    expect(() => assertSafeTestDatabaseUrl("this-is-not-a-url")).toThrow(UnsafeTestDatabaseError);
  });

  it("documents the forbidden domains", () => {
    expect(FORBIDDEN_TEST_DB_HOSTS).toContain("aivencloud.com");
  });
});
