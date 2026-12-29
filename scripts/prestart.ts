// `prestart` — the production boot gate.
//
// Render's start command is `npm run start`, and npm always runs `prestart`
// before `start`. That existing lifecycle hook is exactly where a deploy can
// make the database ready without a Pre-Deploy Command (Render Free has none):
//
//   1. npm run db:migrate  → official Drizzle migrator, serialised by an
//                            advisory lock (safe with several instances)
//   2. npm run db:verify   → read-only schema verification; fails on any
//                            missing table/index/constraint (e.g. the 42P01
//                            "novaverse_profiles does not exist" incident)
//   3. copy-fonts          → local font assets into public/fonts
//
// If any step fails this process exits with a non-zero code, so npm never
// launches `next start`: a half-migrated database is never served.
//
// The migration command is explicit and therefore independent of
// DB_AUTO_MIGRATE (which only governs request-time behaviour and stays "false"
// in production). No seeding happens here, and no existing data is modified
// beyond what the committed migrations themselves define.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { getPgTarget, resolveDbDriver, type DbDriver } from "../src/db/pg";
import { loadEnv } from "./lib/env";

const STEP_TIMEOUT_MS = Number.parseInt(process.env.DB_STARTUP_STEP_TIMEOUT_MS ?? "", 10) || 300_000;
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

function run(step: string, command: string, args: string[]): void {
  const printable = [command, ...args].join(" ");
  console.log(`\n[prestart] ${step}: ${printable}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: process.env,
    timeout: STEP_TIMEOUT_MS,
  });
  if (result.error) {
    const reason =
      (result.error as NodeJS.ErrnoException).code === "ETIMEDOUT"
        ? `timed out after ${STEP_TIMEOUT_MS}ms (DB_STARTUP_STEP_TIMEOUT_MS)`
        : result.error.message;
    throw new StartupError(step, reason);
  }
  if (result.status !== 0) {
    throw new StartupError(step, `exited with code ${result.status ?? "unknown"}`);
  }
}

class StartupError extends Error {
  constructor(
    readonly step: string,
    readonly reason: string,
  ) {
    super(`${step} failed: ${reason}`);
    this.name = "StartupError";
  }
}

function driverOrFail(): DbDriver {
  try {
    return resolveDbDriver();
  } catch (error) {
    throw new StartupError(
      "database configuration",
      error instanceof Error ? error.message : String(error),
    );
  }
}

function main(): void {
  const envFile = loadEnv();
  console.log(`[prestart] code-nova startup gate (env file: ${envFile})`);
  console.log(`[prestart] node ${process.version} · cwd ${process.cwd()}`);

  const driver = driverOrFail();
  console.log(`[prestart] driver=${driver} target=${getPgTarget().description}`);

  if (driver === "sqlite") {
    console.log("[prestart] DB_DRIVER=sqlite — the legacy driver migrates itself; skipping database gate.");
  } else {
    // 1) Migrate through the documented command (official Drizzle migrator).
    run("1/3 applying pending migrations", npmCommand, ["run", "db:migrate"]);
    // 2) Verify structure read-only. A missing table stops the deploy here.
    run("2/3 verifying database schema", npmCommand, ["run", "db:verify"]);
  }

  // 3) Local font assets (no network, idempotent).
  run("3/3 copying local fonts", process.execPath, [path.join(process.cwd(), "scripts", "copy-fonts.mjs")]);

  console.log("\n[prestart] database ready — handing over to `next start`.");
}

try {
  main();
} catch (error) {
  const detail =
    error instanceof StartupError
      ? `${error.step} — ${error.reason}`
      : error instanceof Error
        ? error.message
        : String(error);
  console.error(
    [
      "",
      "[prestart] ==================== STARTUP ABORTED ====================",
      `[prestart] ${detail}`,
      "[prestart] Next.js was NOT started, so no request can hit an incomplete schema.",
      "[prestart] Nothing was deleted or seeded. Fix the reported problem and redeploy;",
      "[prestart] the migration step is idempotent, so re-running is safe.",
      "[prestart] ===========================================================",
      "",
    ].join("\n"),
  );
  process.exit(1);
}
