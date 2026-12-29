// E2E-only preparation of the disposable database used by the browser suite.
//
// Runs once before the production server starts (see playwright.config.ts):
//   1. refuses to run unless the target is the local embedded engine
//      (DB_DRIVER=pglite) in a directory named e2e-pglite under ./data — it can
//      never touch DATABASE_URL, Aiven or Render;
//   2. wipes that directory and rebuilds it with the app's own migrations;
//   3. creates one administrator. The admin role is written directly here
//      because the product deliberately has no public way to grant it.
// It then exits, releasing the embedded database before the server opens it.
import { rm } from "node:fs/promises";
import path from "node:path";
import { hash } from "bcryptjs";
import {
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD,
  E2E_DB_DIR,
  E2E_NORMAL_USER_EMAIL,
  E2E_NORMAL_USER_PASSWORD,
  E2E_SUPER_ADMIN_EMAIL,
  E2E_SUPER_ADMIN_PASSWORD,
  E2E_SUPER_ADMIN_USERNAME,
} from "../e2e/support/e2e-admin";

function fail(message: string): never {
  console.error(`[e2e-seed] refused: ${message}`);
  process.exit(1);
}

async function main() {
  if (process.env.DATABASE_URL?.trim()) fail("DATABASE_URL is set; the E2E seed only runs on the local engine.");
  if (process.env.DB_DRIVER !== "pglite") fail("DB_DRIVER must be pglite.");

  const configured = process.env.DB_PGLITE_DIR?.trim() ?? "";
  if (configured !== E2E_DB_DIR) fail(`DB_PGLITE_DIR must be ${E2E_DB_DIR}.`);

  const root = path.resolve(process.cwd(), "data");
  const dir = path.resolve(process.cwd(), configured);
  if (path.basename(dir) !== "e2e-pglite" || !dir.startsWith(root + path.sep)) {
    fail("the target directory is not the dedicated e2e-pglite folder under ./data.");
  }

  await rm(dir, { recursive: true, force: true });

  // Imported after the guards so the app never connects to anything else.
  const { getPgDb } = await import("../src/db/pg");
  const { getRepositories } = await import("../src/server/repositories");
  const schema = await import("../src/db/schema.pg");

  const repos = getRepositories();
  const admin = await repos.users.createUser({
    name: "مدیر آزمایشی",
    email: E2E_ADMIN_EMAIL,
    passwordHash: await hash(E2E_ADMIN_PASSWORD, 10),
  });
  const db = await getPgDb();
  await db.insert(schema.userRoles).values({ userId: admin.id, role: "admin" }).onConflictDoNothing();

  // Ordinary learner (learner role is added by createUser) for the
  // admin-nav/API denial checks.
  await repos.users.createUser({
    name: "کاربر آزمایشی عادی",
    email: E2E_NORMAL_USER_EMAIL,
    passwordHash: await hash(E2E_NORMAL_USER_PASSWORD, 10),
  });

  // Super Admin analogue of the env-provisioned account: username login,
  // super_admin role, and the forced first-login password change pending.
  const superAdmin = await repos.users.createUser({
    name: "مدیر ارشد آزمایشی",
    email: E2E_SUPER_ADMIN_EMAIL,
    username: E2E_SUPER_ADMIN_USERNAME,
    passwordHash: await hash(E2E_SUPER_ADMIN_PASSWORD, 10),
    mustChangePassword: true,
  });
  await db
    .insert(schema.userRoles)
    .values({ userId: superAdmin.id, role: "super_admin" })
    .onConflictDoNothing();

  console.log("[e2e-seed] disposable database prepared (migrations applied, admin created).");
  process.exit(0);
}

void main().catch((error) => {
  console.error("[e2e-seed] failed:", error instanceof Error ? error.name : "unknown error");
  process.exit(1);
});
