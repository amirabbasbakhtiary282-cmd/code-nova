// Site settings: validation, permission gate, atomic no-op + audit semantics.
// Runs against the embedded PostgreSQL engine (PGlite) like the content-studio
// suite; seeds nothing permanently — every test uses its own context.
import { describe, expect, it, beforeAll } from "vitest";
import { getRepositories } from "@/server/repositories";
import {
  getAdminSettings,
  isRegistrationOpen,
  parseStoredValue,
  updateSiteSettings,
  AdminPermissionError,
  SETTING_DEFINITIONS,
} from "@/server/services/settings";
import type { AuthorizedAdmin } from "@/server/authz/session";

let seq = 0;

/** Creates a real user (FK on audit_logs.user_id requires it) and an actor for it. */
async function makeActor(roles: string[]): Promise<AuthorizedAdmin> {
  seq += 1;
  const repos = getRepositories();
  const user = await repos.users.createUser({
    name: `settings-test-${seq}`,
    email: `settings-test-${Date.now()}-${seq}@example.invalid`,
    passwordHash: "x".repeat(60),
  });
  return { status: "authorized", userId: user.id, name: user.name, email: user.email, roles };
}

describe("parseStoredValue", () => {
  it("returns defaults for unknown keys and missing rows", () => {
    expect(parseStoredValue("site.registration.open", undefined)).toBe(true);
    expect(parseStoredValue("site.announcement.banner", undefined)).toBe("");
    expect(parseStoredValue("no.such.key", "\"anything\"")).toBeUndefined();
  });

  it("parses stored JSON and falls back to the default on corruption", () => {
    expect(parseStoredValue("site.registration.open", "false")).toBe(false);
    expect(parseStoredValue("site.registration.open", "\"yes\"")).toBe(true); // wrong type → default
    expect(parseStoredValue("site.announcement.banner", "\"سلام\"")).toBe("سلام");
    expect(parseStoredValue("site.announcement.banner", "not-json{{{")).toBe("");
  });
});

describe("updateSiteSettings permission gate", () => {
  it("rejects staff without settings:manage before any write", async () => {
    const repos = getRepositories();
    for (const roles of [["admin"], ["content_manager"], ["analyst"], ["learner"]]) {
      const denied = await makeActor(roles);
      await expect(updateSiteSettings(denied, { "site.registration.open": false })).rejects.toThrow(AdminPermissionError);
    }
  });

  it("rejects unknown keys and changes nothing", async () => {
    const superAdmin = await makeActor(["super_admin"]);
    const outcome = await updateSiteSettings(superAdmin, { "site.nope": true });
    expect(outcome.ok).toBe(false);
    expect(outcome.changedKeys).toEqual([]);
  });

  it("rejects invalid values before touching the database", async () => {
    const superAdmin = await makeActor(["super_admin"]);
    const outcome = await updateSiteSettings(superAdmin, { "site.announcement.banner": "x".repeat(281) });
    expect(outcome.ok).toBe(false);
    expect(outcome.changedKeys).toEqual([]);
  });
});

describe("updateSiteSettings write semantics", () => {
  it("applies a change, audits it, and treats an identical rewrite as a no-op", async () => {
    const repos = getRepositories();
    const superAdmin = await makeActor(["super_admin"]);
    const before = await repos.audit.list({ actionPrefix: "admin.settings", page: 1, perPage: 5 });

    const first = await updateSiteSettings(superAdmin, { "site.announcement.banner": "نگهداری شنبه شب" });
    expect(first.ok).toBe(true);
    expect(first.changedKeys).toEqual(["site.announcement.banner"]);

    const afterFirst = await repos.audit.list({ actionPrefix: "admin.settings", page: 1, perPage: 5 });
    expect(afterFirst.total).toBe(before.total + 1);

    const second = await updateSiteSettings(superAdmin, { "site.announcement.banner": "نگهداری شنبه شب" });
    expect(second.ok).toBe(true);
    expect(second.changedKeys).toEqual([]);
    const afterSecond = await repos.audit.list({ actionPrefix: "admin.settings", page: 1, perPage: 5 });
    expect(afterSecond.total).toBe(afterFirst.total); // no no-op audit rows

    // Cleanup: clear the banner so public rendering is unaffected.
    await updateSiteSettings(superAdmin, { "site.announcement.banner": "" });
  });

  it("registration gate reads the stored value (default open)", async () => {
    const superAdmin = await makeActor(["super_admin"]);
    await updateSiteSettings(superAdmin, { "site.registration.open": true });
    expect(await isRegistrationOpen()).toBe(true);
    await updateSiteSettings(superAdmin, { "site.registration.open": false });
    expect(await isRegistrationOpen()).toBe(false);
    await updateSiteSettings(superAdmin, { "site.registration.open": true });
    expect(await isRegistrationOpen()).toBe(true);
  });
});

describe("getAdminSettings", () => {
  it("staff with settings:view get the merged view; others are rejected", async () => {
    const adminView = await getAdminSettings(await makeActor(["admin"]));
    expect(adminView).toHaveLength(SETTING_DEFINITIONS.length);
    for (const item of adminView) {
      expect(typeof item.label).toBe("string");
      expect(["boolean", "text"]).toContain(item.kind);
    }
    await expect(getAdminSettings(await makeActor(["writer"]))).rejects.toThrow(AdminPermissionError);
    await expect(getAdminSettings(await makeActor(["analyst"]))).rejects.toThrow(AdminPermissionError);
    await expect(getAdminSettings(await makeActor(["moderator"]))).rejects.toThrow(AdminPermissionError);
  });
});
