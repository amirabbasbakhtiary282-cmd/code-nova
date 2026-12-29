// Pure policy tests for the central RBAC module. No database, no session:
// the permission decision must be provable in isolation.
import { describe, expect, it } from "vitest";
import {
  ADMIN_PERMISSIONS,
  SUPER_ADMIN_PERMISSIONS,
  can,
  hasRole,
  isAdmin,
  isSuperAdmin,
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
  it("grants admin for admin and super_admin", () => {
    expect(isAdmin(["admin"])).toBe(true);
    expect(isAdmin(["learner", "admin"])).toBe(true);
    expect(isAdmin([" ADMIN "])).toBe(true);
    expect(isAdmin(["super_admin"])).toBe(true);
  });

  it("denies learner, mentor, staff non-super roles and unknown roles", () => {
    expect(isAdmin([])).toBe(false);
    expect(isAdmin(["learner"])).toBe(false);
    expect(isAdmin(["mentor"])).toBe(false);
    expect(isAdmin(["content_manager"])).toBe(false);
    expect(isAdmin(["writer"])).toBe(false);
    expect(isAdmin(["reviewer"])).toBe(false);
    expect(isAdmin(["instructor"])).toBe(false);
    expect(isAdmin(["moderator"])).toBe(false);
    expect(isAdmin(["analyst"])).toBe(false);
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
  it("grants the admin set to admin (no super-admin-only codes)", () => {
    expect(permissionsForRoles(["admin"])).toEqual(new Set(ADMIN_PERMISSIONS));
    expect(can(["admin"], "admin:access")).toBe(true);
    expect(can(["admin"], "admin:settings:view")).toBe(true);
    expect(can(["admin"], "admin:settings:manage")).toBe(false);
    expect(can(["admin"], "admin:roles:manage")).toBe(false);
  });

  it("grants the full set to super_admin", () => {
    expect(permissionsForRoles(["super_admin"])).toEqual(new Set(SUPER_ADMIN_PERMISSIONS));
    expect(can(["super_admin"], "admin:settings:manage")).toBe(true);
    expect(can(["super_admin"], "admin:roles:manage")).toBe(true);
    expect(isSuperAdmin(["super_admin"])).toBe(true);
    expect(isSuperAdmin(["admin"])).toBe(false);
  });

  it("maps every staff role to its least-privilege grant and nothing more", () => {
    const expected: Record<string, readonly string[]> = {
      content_manager: [
        "admin:access",
        "admin:courses:view",
        "admin:courses:manage",
        "admin:content:view",
        "admin:content:manage",
        "admin:content:review",
        "admin:blog:view",
        "admin:blog:manage",
        "admin:blog:review",
        "admin:feedback:view",
      ],
      writer: ["admin:access", "admin:blog:view", "admin:blog:manage"],
      reviewer: ["admin:access", "admin:blog:view", "admin:blog:review", "admin:content:view", "admin:content:review"],
      instructor: ["admin:access", "admin:courses:view", "admin:content:view"],
      moderator: ["admin:access", "admin:blog:view", "admin:blog:moderate"],
      analyst: ["admin:access", "admin:stats:view", "admin:reports:view", "admin:feedback:view"],
    };
    for (const [role, permissions] of Object.entries(expected)) {
      expect([...permissionsForRoles([role])].sort()).toEqual([...permissions].sort());
    }
    // No staff role grants user, security, settings or role-management access.
    for (const role of Object.keys(expected)) {
      expect(can([role], "admin:users:view")).toBe(false);
      expect(can([role], "admin:security:view")).toBe(false);
      expect(can([role], "admin:settings:view")).toBe(false);
      expect(can([role], "admin:roles:manage")).toBe(false);
    }
    // Feedback AI triage: analyst/content_manager/admin only (deny-by-default).
    expect(can(["analyst"], "admin:feedback:view")).toBe(true);
    expect(can(["content_manager"], "admin:feedback:view")).toBe(true);
    expect(can(["admin"], "admin:feedback:view")).toBe(true);
    expect(can(["learner"], "admin:feedback:view")).toBe(false);
    expect(can(["writer"], "admin:feedback:view")).toBe(false);
    expect(can(["moderator"], "admin:feedback:view")).toBe(false);
    // Writer cannot publish; reviewer cannot edit; moderator cannot publish.
    expect(can(["writer"], "admin:blog:review")).toBe(false);
    expect(can(["reviewer"], "admin:blog:manage")).toBe(false);
    expect(can(["moderator"], "admin:blog:review")).toBe(false);
  });

  it("separates the Content Studio author and reviewer tiers", () => {
    // Reviewer holds the review tier only: can approve/reject/publish content
    // but cannot edit it or submit it for review.
    expect(can(["reviewer"], "admin:content:review")).toBe(true);
    expect(can(["reviewer"], "admin:content:manage")).toBe(false);
    // Instructor stays read-only on content.
    expect(can(["instructor"], "admin:content:view")).toBe(true);
    expect(can(["instructor"], "admin:content:manage")).toBe(false);
    expect(can(["instructor"], "admin:content:review")).toBe(false);
    // Manager tier (content_manager/admin/super_admin) holds both.
    for (const role of ["content_manager", "admin", "super_admin"]) {
      expect(can([role], "admin:content:manage")).toBe(true);
      expect(can([role], "admin:content:review")).toBe(true);
    }
    // Blog author (writer) has no content permissions at all.
    expect(can(["writer"], "admin:content:manage")).toBe(false);
    expect(can(["writer"], "admin:content:review")).toBe(false);
  });

  it("grants nothing to learner, mentor and unknown roles", () => {
    expect(permissionsForRoles(["learner"]).size).toBe(0);
    expect(permissionsForRoles(["mentor"]).size).toBe(0);
    expect(can(["learner"], "admin:access")).toBe(false);
    expect(can(["super-admin"], "admin:access")).toBe(false);
    expect(can(["SUPER_ADMIN"], "admin:access")).toBe(true); // normalization is case-insensitive
  });

  it("unions permissions across multiple roles", () => {
    expect(permissionsForRoles(["learner", "analyst"])).toEqual(permissionsForRoles(["analyst"]));
    expect(permissionsForRoles(["writer", "reviewer"])).toEqual(
      new Set([
        "admin:access",
        "admin:blog:view",
        "admin:blog:manage",
        "admin:blog:review",
        "admin:content:view",
        "admin:content:review",
      ]),
    );
    expect(permissionsForRoles(["learner", "admin"])).toEqual(new Set(ADMIN_PERMISSIONS));
  });
});
