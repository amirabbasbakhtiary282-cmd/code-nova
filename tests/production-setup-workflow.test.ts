// Static guarantees for .github/workflows/production-setup.yml.
//
// The workflow itself is never executed by the test suite (it is a manual,
// main-only production bootstrap); these assertions pin the safety
// properties that make running it by hand acceptable:
//   - workflow_dispatch ONLY — no push/pull_request/schedule trigger, so
//     merging code can never run it against production;
//   - the job additionally requires refs/heads/main, so even a manual
//     dispatch from a feature branch is skipped;
//   - exactly one run at a time (concurrency, never cancelled midway);
//   - step order npm ci → secrets check → db:migrate → db:status →
//     admin:provision, with no seeding and no error-swallowing;
//   - secrets are only referenced through env mappings and are never
//     printed (no echo of secret values, no env dumps, no `set -x`).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const workflowPath = path.resolve(process.cwd(), ".github/workflows/production-setup.yml");
const workflow = fs.readFileSync(workflowPath, "utf8");

function indexOfOrThrow(needle: string): number {
  const index = workflow.indexOf(needle);
  if (index === -1) throw new Error(`workflow is missing: ${needle}`);
  return index;
}

describe("production-setup workflow: manual-only activation", () => {
  it("is named production-setup and triggers only on workflow_dispatch", () => {
    expect(workflow).toContain("name: production-setup");
    expect(workflow).toMatch(/^on:\s*\n\s+workflow_dispatch:\s*$/m);
  });

  it("has no automatic triggers (push / pull_request / schedule / cron)", () => {
    expect(workflow).not.toMatch(/^\s{2}push:/m);
    expect(workflow).not.toMatch(/^\s{2}pull_request(_target)?:/m);
    expect(workflow).not.toMatch(/^\s{2}schedule:/m);
    expect(workflow).not.toContain("cron:");
  });

  it("only runs from main, even when dispatched manually from another ref", () => {
    expect(workflow).toContain("github.event_name == 'workflow_dispatch'");
    expect(workflow).toContain("github.ref == 'refs/heads/main'");
  });

  it("serializes runs and never cancels a migration halfway", () => {
    expect(workflow).toMatch(/concurrency:\s*\n\s+group:\s*production-setup\s*\n\s+cancel-in-progress:\s*false/);
  });

  it("runs with least-privilege token permissions", () => {
    expect(workflow).toMatch(/permissions:\s*\n\s+contents:\s*read/);
  });
});

describe("production-setup workflow: step order and safety rails", () => {
  it("runs npm ci, the secrets check, migrate, status and provisioning in that order", () => {
    const ci = indexOfOrThrow("npm ci");
    const secretsCheck = indexOfOrThrow("Verify required secrets are configured");
    const migrate = indexOfOrThrow("npm run db:migrate");
    const status = indexOfOrThrow("npm run db:status");
    const provision = indexOfOrThrow("npm run admin:provision");
    expect(ci).toBeLessThan(secretsCheck);
    expect(secretsCheck).toBeLessThan(migrate);
    expect(migrate).toBeLessThan(status);
    expect(status).toBeLessThan(provision);
  });

  it("never seeds, deletes data or swallows step failures", () => {
    expect(workflow).not.toMatch(/run:\s*npm run db:seed/);
    expect(workflow).not.toContain("continue-on-error");
    expect(workflow.toUpperCase()).not.toContain("DROP TABLE");
    expect(workflow.toUpperCase()).not.toContain("TRUNCATE");
    expect(workflow.toUpperCase()).not.toContain("DELETE FROM");
    // The only writers are the explicit steps: no auto-migrate/auto-seed
    // side effects while connecting for provisioning.
    expect(workflow).toContain('DB_AUTO_MIGRATE: "false"');
    expect(workflow).toContain('DB_AUTO_SEED: "false"');
  });

  it("maps the four required secrets into env without ever printing them", () => {
    expect(workflow).toContain("DATABASE_URL: ${{ secrets.PRODUCTION_DATABASE_URL }}");
    expect(workflow).toContain("ADMIN_USERNAME: ${{ secrets.ADMIN_USERNAME }}");
    expect(workflow).toContain("ADMIN_EMAIL: ${{ secrets.ADMIN_EMAIL }}");
    expect(workflow).toContain("ADMIN_INITIAL_PASSWORD: ${{ secrets.ADMIN_INITIAL_PASSWORD }}");

    // The secrets check reports only presence (by secret NAME).
    expect(workflow).toContain("Repository secret PRODUCTION_DATABASE_URL is not set");
    expect(workflow).toContain("Repository secret ADMIN_USERNAME is not set");
    expect(workflow).toContain("Repository secret ADMIN_EMAIL is not set");
    expect(workflow).toContain("Repository secret ADMIN_INITIAL_PASSWORD is not set");

    // No secret value is ever echoed, dumped or traced. (The workflow's
    // header comment mentions `set -x` to forbid it — match real shell
    // lines only, not prose.)
    expect(workflow).not.toMatch(/^\s*set -x\b/m);
    expect(workflow).not.toMatch(/run:\s*set\s+-x/);
    expect(workflow).not.toContain("printenv");
    expect(workflow).not.toMatch(/echo[^\n]*\$\{?(DATABASE_URL|ADMIN_USERNAME|ADMIN_EMAIL|ADMIN_INITIAL_PASSWORD)/);
    expect(workflow).not.toMatch(/echo[^\n]*\$DB_SSL_CA/);
  });
});
