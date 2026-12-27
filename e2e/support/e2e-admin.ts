// Credentials of the disposable E2E administrator. They exist only inside the
// throwaway local PGlite directory created for the browser suite (see
// scripts/e2e-seed.ts). They are not secrets and grant nothing outside that DB.
export const E2E_ADMIN_EMAIL = "e2e-admin@example.test";
export const E2E_ADMIN_PASSWORD = "e2e-admin-password-not-real";
export const E2E_DB_DIR = "./data/e2e-pglite";
