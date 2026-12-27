// Pure policy tests for the central RBAC module. No database, no session:
// the permission decision must be provable in isolation.
import { describe, expect, it } from "vitest";
import {
  ADMIN_PERMISSIONS,
  FUTURE_ROLES,
  can,
  hasRole,
  isAdmin,
  normalizeRoles,
  permissionsForRoles,
} from "@/server/authz/permissions";

describe("normalizeRoles", () => {
  it("lowercases, trims and dedupes role input", () => {
    expect(normalizeRoles([" Admin ", "admin", "LEARNER", "learner"])).toEqual(["admin", "learner"]);
  });

  it("drops non-strings, blanks and non-array input (default deny)", () => {
    expect(normalizeRoles([42, null, undefined, {}, "  ", "admin"])).toEqual(["admin"]);
    expect(normalizeRoles("admin")).toEqual([]);
    expect(normalizeRoles(null)).toEqual([]);
    expect(normalizeRoles(undefined)).toEqual([]);
  });
});

describe("isAdmin", () => {
  it("grants admin only for the admin role", () => {
    expect(isAdmin(["admin"])).toBe(true);
    expect(isAdmin(["learner", "admin"])).toBe(true);
    expect(isAdmin([" ADMIN "])).toBe(true);
  });

  it("denies learner, mentor, future roles and unknown roles", () => {
    expect(isAdmin([])).toBe(false);
    expect(isAdmin(["learner"])).toBe(false);
    expect(isAdmin(["mentor"])).toBe(false);
    for (const role of FUTURE_ROLES) {
      expect(isAdmin([role])).toBe(false);
    }
    expect(isAdmin(["super_admin", "content_manager", "analyst"])).toBe(false);
    expect(isAdmin(["administrator"])).toBe(false);
    expect(isAdmin([""])).toBe(false);
  });
});

describe("hasRole", () => {
  it("is case-insensitive and ignores blanks", () => {
    expect(hasRole(["Mentor"], "mentor")).toBe(true);
    expect(hasRole(["learner"], "mentor")).toBe(false);
    expect(hasRole(["learner"], "  ")).toBe(false);
  });
});

describe("permissionsForRoles / can", () => {
  it("grants every admin permission to admin", () => {
    expect(permissionsForRoles(["admin"])).toEqual(new Set(ADMIN_PERMISSIONS));
    expect(can(["admin"], "admin:access")).toBe(true);
    expect(can(["admin"], "admin:settings:view")).toBe(true);
  });

  it("grants nothing to non-admin and unknown roles", () => {
    expect(permissionsForRoles(["learner"]).size).toBe(0);
    expect(permissionsForRoles(["mentor"]).size).toBe(0);
    expect(permissionsForRoles(["super_admin"]).size).toBe(0);
    expect(can(["learner"], "admin:access")).toBe(false);
  });

  it("unions permissions across multiple roles", () => {
    // Only admin grants anything today; a mixed list still yields the admin set.
    expect(permissionsForRoles(["learner", "admin"])).toEqual(new Set(ADMIN_PERMISSIONS));
  });
});
