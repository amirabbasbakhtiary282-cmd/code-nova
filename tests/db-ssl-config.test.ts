// Fix 1 — PostgreSQL TLS.
//
// The URL must never be able to override the SSL object: `pg-connection-string`
// would otherwise turn `?sslmode=no-verify` into a silently unverified
// connection. These tests pin the rules:
//   * SSL parameters are stripped from the connection string given to `pg`,
//   * TLS is decided by DB_SSL / DB_SSL_CA only (DB_SSL wins over the URL),
//   * certificate verification is ON unless DB_SSL_REJECT_UNAUTHORIZED=false.
import type { ConnectionOptions } from "node:tls";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildPoolConfig, stripSslParams, sslVerificationEnabled } from "@/db/pg";

const MANAGED = "postgresql://avnadmin:s3cret@pg-1f2e3d-codenova.a.aivencloud.com:23456/defaultdb";

const ENV_KEYS = [
  "DB_SSL",
  "DB_SSL_CA",
  "DB_SSL_REJECT_UNAUTHORIZED",
  "DB_POOL_MAX",
  "DB_CONNECT_TIMEOUT_MS",
] as const;

let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function sslOf(config: ReturnType<typeof buildPoolConfig>): ConnectionOptions | boolean | undefined {
  return config.ssl as ConnectionOptions | boolean | undefined;
}

describe("SSL query parameters", () => {
  it("strips sslmode and friends before pg sees the connection string", () => {
    const stripped = stripSslParams(`${MANAGED}?sslmode=no-verify&application_name=codenova`);
    expect(stripped).toBe(`${MANAGED}?application_name=codenova`);
    expect(stripped).not.toContain("sslmode");
  });

  it("removes a query string made up only of SSL parameters", () => {
    expect(stripSslParams(`${MANAGED}?sslmode=require&sslrootcert=/tmp/ca.pem`)).toBe(MANAGED);
    expect(stripSslParams(`${MANAGED}?ssl=true`)).toBe(MANAGED);
  });

  it("keeps unrelated parameters and the password untouched", () => {
    const url = "postgresql://user:p%40ss@db.example.com:5432/codenova?options=-c%20search_path%3Dpublic&sslmode=require";
    const stripped = stripSslParams(url);
    expect(stripped).toBe("postgresql://user:p%40ss@db.example.com:5432/codenova?options=-c%20search_path%3Dpublic");
  });

  it("always hands pg a connection string without sslmode", () => {
    const config = buildPoolConfig(`${MANAGED}?sslmode=require`);
    expect(config.connectionString).not.toContain("sslmode");
    expect(config.connectionString).toBe(MANAGED);
  });
});

describe("TLS decision", () => {
  it("a URL sslmode can request TLS but never disables verification", () => {
    const config = buildPoolConfig(`${MANAGED}?sslmode=no-verify`);
    expect(sslOf(config)).toEqual({ rejectUnauthorized: true });
    expect(sslVerificationEnabled()).toBe(true);
  });

  it("an explicit DB_SSL=false wins over the URL (and sends no ssl object)", () => {
    process.env.DB_SSL = "false";
    const config = buildPoolConfig(`${MANAGED}?sslmode=require`);
    expect(sslOf(config)).toBe(false);
  });

  it("an explicit DB_SSL=true enables TLS even when the URL says disable", () => {
    process.env.DB_SSL = "true";
    const config = buildPoolConfig(`${MANAGED}?sslmode=disable`);
    expect(sslOf(config)).toEqual({ rejectUnauthorized: true });
  });

  it("no TLS signal at all means no TLS", () => {
    const config = buildPoolConfig("postgresql://u:p@127.0.0.1:5432/codenova");
    expect(sslOf(config)).toBe(false);
  });

  it("DB_SSL_CA pins the provider CA and keeps verification enabled by default", () => {
    process.env.DB_SSL = "true";
    process.env.DB_SSL_CA = "-----BEGIN CERTIFICATE-----\nfake\n-----END CERTIFICATE-----";
    const ssl = sslOf(buildPoolConfig(MANAGED));
    expect(ssl).toMatchObject({ rejectUnauthorized: true });
    expect((ssl as ConnectionOptions).ca).toContain("BEGIN CERTIFICATE");
  });

  it("verification is only disabled by the explicit literal DB_SSL_REJECT_UNAUTHORIZED=false", () => {
    process.env.DB_SSL = "true";

    process.env.DB_SSL_REJECT_UNAUTHORIZED = "0";
    expect(sslOf(buildPoolConfig(MANAGED))).toEqual({ rejectUnauthorized: true });

    process.env.DB_SSL_REJECT_UNAUTHORIZED = "no";
    expect(sslOf(buildPoolConfig(MANAGED))).toEqual({ rejectUnauthorized: true });

    process.env.DB_SSL_REJECT_UNAUTHORIZED = "false";
    expect(sslOf(buildPoolConfig(MANAGED))).toEqual({ rejectUnauthorized: false });
  });

  it("refuses a CA when TLS is explicitly disabled", () => {
    process.env.DB_SSL = "false";
    process.env.DB_SSL_CA = "-----BEGIN CERTIFICATE-----";
    expect(() => buildPoolConfig(MANAGED)).toThrow(/TLS is disabled/);
  });

  it("rejects an unrecognised DB_SSL value instead of guessing", () => {
    process.env.DB_SSL = "maybe";
    expect(() => buildPoolConfig(MANAGED)).toThrow(/DB_SSL/);
  });
});

describe("pool sizing", () => {
  it("defaults to 5 connections (Free plan friendly)", () => {
    expect(buildPoolConfig(MANAGED).max).toBe(5);
  });

  it("honours DB_POOL_MAX and clamps it", () => {
    process.env.DB_POOL_MAX = "12";
    expect(buildPoolConfig(MANAGED).max).toBe(12);
    process.env.DB_POOL_MAX = "500";
    expect(buildPoolConfig(MANAGED).max).toBe(50);
    process.env.DB_POOL_MAX = "not-a-number";
    expect(buildPoolConfig(MANAGED).max).toBe(5);
  });

  it("defaults the connect timeout so health probes fail fast", () => {
    expect(buildPoolConfig(MANAGED).connectionTimeoutMillis).toBe(10_000);
  });
});
