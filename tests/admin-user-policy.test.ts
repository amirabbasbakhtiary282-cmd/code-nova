// Pure policy tests for admin user management (no database, no session).
// Account enable/disable is intentionally out of scope for this phase.
import { describe, expect, it } from "vitest";
import { evaluateRoleChange, isAssignableRole } from "@/server/authz/user-management";
import { KNOWN_ROLES } from "@/server/authz/permissions";
import {
  AdminInputError,
  parseAdminUserListQuery,
  parseDateInput,
  parseUserId,
} from "@/server/services/admin-users";

const ACTOR = 1;
const OTHER = 2;

describe("isAssignableRole", () => {
  it("allows every staff role the panel manages", () => {
    for (const role of ["mentor", "admin", "content_manager", "writer", "reviewer", "instructor", "moderator", "analyst"]) {
      expect(isAssignableRole(role)).toBe(true);
    }
  });

  it("rejects the base role and super_admin (provisioned manually only)", () => {
    for (const role of ["learner", "super_admin"]) {
      expect(isAssignableRole(role)).toBe(false);
    }
  });

  it("rejects non-strings and look-alikes (no normalization tricks)", () => {
    expect(isAssignableRole(undefined)).toBe(false);
    expect(isAssignableRole(["admin"])).toBe(false);
    expect(isAssignableRole("Admin")).toBe(false);
    expect(isAssignableRole(" admin ")).toBe(false);
    expect(isAssignableRole("admin' OR '1'='1")).toBe(false);
  });
});

describe("evaluateRoleChange", () => {
  const base = {
    actorId: ACTOR,
    targetId: OTHER,
    targetRoles: ["learner"],
    adminCount: 2,
  };

  it("grants an assignable role that the target does not hold", () => {
    expect(evaluateRoleChange({ ...base, role: "mentor", grant: true })).toEqual({ allowed: true, changed: true });
  });

  it("reports a no-op when granting a held role (no audit should follow)", () => {
    expect(
      evaluateRoleChange({ ...base, targetRoles: ["learner", "mentor"], role: "mentor", grant: true }),
    ).toEqual({ allowed: true, changed: false });
  });

  it("reports a no-op when revoking a role the target does not hold", () => {
    expect(evaluateRoleChange({ ...base, role: "mentor", grant: false })).toEqual({ allowed: true, changed: false });
  });

  it("refuses non-assignable roles, even when granting them", () => {
    expect(evaluateRoleChange({ ...base, role: "super_admin", grant: true })).toEqual({
      allowed: false,
      reason: "not_assignable",
    });
    expect(evaluateRoleChange({ ...base, role: "learner", grant: false })).toEqual({
      allowed: false,
      reason: "not_assignable",
    });
  });

  it("lets an admin revoke another admin while another active admin remains", () => {
    expect(
      evaluateRoleChange({ ...base, targetRoles: ["learner", "admin"], role: "admin", grant: false, adminCount: 2 }),
    ).toEqual({ allowed: true, changed: true });
  });

  it("refuses to revoke the last active admin", () => {
    expect(
      evaluateRoleChange({ ...base, targetRoles: ["admin"], role: "admin", grant: false, adminCount: 1 }),
    ).toEqual({ allowed: false, reason: "last_active_admin" });
  });

  it("refuses an admin revoking their own admin role", () => {
    expect(
      evaluateRoleChange({
        ...base,
        actorId: ACTOR,
        targetId: ACTOR,
        targetRoles: ["admin"],
        role: "admin",
        grant: false,
        adminCount: 3,
      }),
    ).toEqual({ allowed: false, reason: "self_action" });
  });

  it("allows an admin to drop their own non-admin role", () => {
    expect(
      evaluateRoleChange({
        ...base,
        actorId: ACTOR,
        targetId: ACTOR,
        targetRoles: ["admin", "mentor"],
        role: "mentor",
        grant: false,
      }),
    ).toEqual({ allowed: true, changed: true });
  });
});

describe("parseAdminUserListQuery", () => {
  it("accepts an empty query with safe defaults", () => {
    const parsed = parseAdminUserListQuery({});
    expect(parsed).toEqual({ search: "", role: null, sort: "newest", joinedFrom: null, joinedTo: null, status: "all", page: 1, pageSize: 20 });
  });

  it("accepts only allowlisted sort orders and never falls back silently", () => {
    for (const sort of ["newest", "oldest", "name", "email"] as const) {
      expect(parseAdminUserListQuery({ sort }).sort).toBe(sort);
    }
    expect(() => parseAdminUserListQuery({ sort: "password_hash" })).toThrow(AdminInputError);
    expect(() => parseAdminUserListQuery({ sort: "name; DROP TABLE users" })).toThrow(AdminInputError);
  });

  it("treats SQL-looking search text as plain text (no rejection, no reshaping)", () => {
    const parsed = parseAdminUserListQuery({ q: "x' OR 1=1 --" });
    expect(parsed.search).toBe("x' OR 1=1 --");
  });

  it("strips control characters and trims the search term", () => {
    expect(parseAdminUserListQuery({ q: "  ali\u0000ce\n " }).search).toBe("ali ce");
  });

  it("rejects an overly long search", () => {
    expect(() => parseAdminUserListQuery({ q: "a".repeat(101) })).toThrow(AdminInputError);
  });

  it("accepts only known roles and never widens an unknown role to 'all'", () => {
    expect(parseAdminUserListQuery({ role: "mentor" }).role).toBe("mentor");
    expect(parseAdminUserListQuery({ role: "super_admin" }).role).toBe("super_admin");
    expect(() => parseAdminUserListQuery({ role: "administrator" })).toThrow(AdminInputError);
    expect(() => parseAdminUserListQuery({ role: "admin OR 1=1" })).toThrow(AdminInputError);
  });

  it("accepts every known role as a FILTER, even ones that are not assignable", () => {
    // Regression (E2E admin-users): filtering by role is a read-only query
    // over existing assignments; assignability is a separate axis. Every
    // KNOWN_ROLES value must parse, including "super_admin" and the base
    // "learner" role — while "super_admin"/"learner" stay non-assignable.
    for (const role of KNOWN_ROLES) {
      expect(parseAdminUserListQuery({ role }).role).toBe(role);
    }
    expect(isAssignableRole("super_admin")).toBe(false);
    expect(isAssignableRole("learner")).toBe(false);
    for (const unknown of ["administrator", "super-admin", "SUPER_ADMIN", "root", ""]) {
      if (unknown === "") continue; // empty = no filter, by design
      expect(() => parseAdminUserListQuery({ role: unknown })).toThrow(AdminInputError);
    }
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parseAdminUserListQuery({ role: ["mentor", "admin"] }).role).toBe("mentor");
  });

  it("parses inclusive day bounds into [from, nextDayStart)", () => {
    const parsed = parseAdminUserListQuery({ from: "2026-01-01", to: "2026-01-31" });
    expect(parsed.joinedFrom?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(parsed.joinedTo?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("rejects impossible dates and malformed formats", () => {
    expect(parseDateInput("2026-02-31")).toBeNull();
    expect(parseDateInput("2026-1-5")).toBeNull();
    expect(parseDateInput("2026-01-01T00:00:00Z")).toBeNull();
    expect(() => parseAdminUserListQuery({ from: "2026-02-31" })).toThrow(AdminInputError);
  });

  it("rejects a range whose start is after its end", () => {
    expect(() => parseAdminUserListQuery({ from: "2026-03-10", to: "2026-03-01" })).toThrow(AdminInputError);
  });

  it("validates the page number and clamps it to a sane maximum", () => {
    expect(parseAdminUserListQuery({ page: "3" }).page).toBe(3);
    expect(parseAdminUserListQuery({ page: "99999" }).page).toBe(10_000);
    expect(() => parseAdminUserListQuery({ page: "-1" })).toThrow(AdminInputError);
    expect(() => parseAdminUserListQuery({ page: "1e3" })).toThrow(AdminInputError);
  });
});

describe("parseUserId", () => {
  it("accepts positive integer ids as numbers or strings", () => {
    expect(parseUserId(42)).toBe(42);
    expect(parseUserId("42")).toBe(42);
    expect(parseUserId(" 7 ")).toBe(7);
  });

  it("rejects injection-shaped, negative, zero, fractional and overflowing ids", () => {
    for (const bad of ["1 OR 1=1", "-1", "0", "1.5", "1e3", "", "99999999999", 2_147_483_648, null, undefined, [1]]) {
      expect(() => parseUserId(bad)).toThrow(AdminInputError);
    }
  });
});
