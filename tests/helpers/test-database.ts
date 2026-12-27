// Hard guard: the test suite must never touch the user's Aiven database.
//
// Tests are destructive by design (they truncate user tables, create accounts
// and re-run migrations), so pointing TEST_DATABASE_URL at a real managed
// instance would destroy real learner data. Only the embedded engine or a
// local/CI scratch server is allowed.
export const FORBIDDEN_TEST_DB_HOSTS = ["aivencloud.com", "aiven.io"] as const;

export class UnsafeTestDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeTestDatabaseError";
  }
}

function hostMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/**
 * Throws when a TEST_DATABASE_URL points at a forbidden (managed/Aiven) host.
 * An empty value is fine — the suite then uses the embedded engine.
 */
export function assertSafeTestDatabaseUrl(rawUrl: string | undefined): void {
  const value = rawUrl?.trim();
  if (!value) return;

  let hostname: string;
  try {
    hostname = new URL(value).hostname.toLowerCase();
  } catch {
    throw new UnsafeTestDatabaseError(
      "TEST_DATABASE_URL is not a valid URL. Refusing to run the test suite against an unknown target.",
    );
  }

  if (!hostname) {
    throw new UnsafeTestDatabaseError("TEST_DATABASE_URL has no hostname. Refusing to run the test suite.");
  }

  for (const domain of FORBIDDEN_TEST_DB_HOSTS) {
    if (hostMatches(hostname, domain)) {
      throw new UnsafeTestDatabaseError(
        `Refusing to run the test suite against "${hostname}" (${domain}).\n` +
          "The tests truncate tables and re-run migrations — they must never run against the Aiven\n" +
          "database. Use the embedded engine (unset TEST_DATABASE_URL) or a local/CI scratch\n" +
          "PostgreSQL such as postgresql://postgres:postgres@localhost:5432/codenova_test.",
      );
    }
  }
}
