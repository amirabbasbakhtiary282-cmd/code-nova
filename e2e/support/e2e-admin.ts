// Credentials of the disposable E2E administrator. They exist only inside the
// throwaway local PGlite directory created for the browser suite (see
// scripts/e2e-seed.ts). They are not secrets and grant nothing outside that DB.
export const E2E_ADMIN_EMAIL = "e2e-admin@example.test";
export const E2E_ADMIN_PASSWORD = "e2e-admin-password-not-real";
export const E2E_DB_DIR = "./data/e2e-pglite";

// Env-provisioned Super Admin analogue (username + email login, forced
// first-login password change). Lives only in the disposable E2E database.
export const E2E_SUPER_ADMIN_USERNAME = "e2e-superadmin";
export const E2E_SUPER_ADMIN_EMAIL = "e2e-super-admin@example.test";
export const E2E_SUPER_ADMIN_PASSWORD = "e2e-super-admin-initial-password";
export const E2E_SUPER_ADMIN_NEW_PASSWORD = "e2e-super-admin-changed-password";

// Ordinary learner for nav/API denial checks.
export const E2E_NORMAL_USER_EMAIL = "e2e-user@example.test";
export const E2E_NORMAL_USER_PASSWORD = "e2e-user-password-not-real";
