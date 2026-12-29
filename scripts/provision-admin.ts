// Creates (or idempotently re-validates) the dedicated Super Admin account
// from the server environment: ADMIN_USERNAME, ADMIN_EMAIL and
// ADMIN_INITIAL_PASSWORD. Run by an operator with server/shell access, e.g.
// a Render one-off job or shell:
//
//   npm run admin:provision
//
// The initial password is never printed, logged or stored in plaintext —
// only its bcrypt hash reaches the database, and the account stays flagged
// mustChangePassword until the first login replaces it. See
// src/server/services/admin-provision.ts for the safety rules (in
// particular: an existing ordinary account is never silently promoted).
import { ProvisionError, provisionSuperAdminFromEnv } from "../src/server/services/admin-provision";

async function main(): Promise<void> {
  const result = await provisionSuperAdminFromEnv();
  console.log(
    `[provision-admin] Super Admin ready: status=${result.status} user_id=${result.userId} ` +
      `username=${result.username} email=${result.email} must_change_password=${result.mustChangePassword}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    if (error instanceof ProvisionError) {
      console.error(`[provision-admin] refused: ${error.message}`);
    } else {
      console.error("[provision-admin] failed:", error instanceof Error ? error.name : "unknown error");
    }
    process.exit(1);
  });
