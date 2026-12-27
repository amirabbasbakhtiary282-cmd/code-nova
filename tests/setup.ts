import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database";

// Test database selection — must run before any app module reads the env.
//
// Default: the embedded PostgreSQL engine (PGlite, in-process, in-memory).
// It runs the REAL PostgreSQL migrations from drizzle-pg/, so the repository
// tests exercise the same SQL dialect the production server uses.
//
// Set TEST_DATABASE_URL to run the same suite against a scratch PostgreSQL
// server (e.g. a CI service container):
//   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codenova_test npm test
// It is asserted below that this is NOT a managed/Aiven host: the suite
// truncates tables, so it must never see real user data.
const externalTestDatabase = process.env.TEST_DATABASE_URL?.trim();
assertSafeTestDatabaseUrl(externalTestDatabase);

if (externalTestDatabase) {
  process.env.DB_DRIVER = "postgres";
  process.env.DATABASE_URL = externalTestDatabase;
} else {
  delete process.env.DATABASE_URL;
  process.env.DB_DRIVER = "pglite";
  // In-memory: every test file (vitest fork) gets a pristine database.
  process.env.DB_PGLITE_DIR = ":memory:";
}

// Migrations and content seeding always run for the test database.
process.env.DB_AUTO_MIGRATE = "true";
process.env.DB_AUTO_SEED = "true";

// The legacy SQLite driver keeps a per-process database file so its own test
// file stays isolated from anything else on disk.
const file = path.join(os.tmpdir(), `codenova-test-${process.pid}-${Date.now()}.db`);
process.env.DB_FILE = file;
try {
  fs.rmSync(file, { force: true });
  fs.rmSync(`${file}-wal`, { force: true });
  fs.rmSync(`${file}-shm`, { force: true });
} catch {
  // best effort
}

// Warm the database BEFORE the first test of this file starts.
//
// The first use of the embedded engine boots the WASM runtime, applies every
// migration and seeds the content set. Done lazily, that work ran inside the
// first test body and was charged against the 5 s per-test timeout: under CPU
// contention (parallel vitest forks on a shared runner) several files timed
// out on their first test, and the failures moved from file to file between
// runs. Doing the bootstrap here, at file setup, keeps it out of the test
// budget without raising any timeout or changing any assertion.
//
// Files that need a pristine, unmigrated database (tests/db-health.test.ts)
// call closePg() in their own beforeAll; the next getPgDb() then creates a
// fresh in-memory engine, so their expectations still hold.
const { getPgDb } = await import("@/db/pg");
await getPgDb();
