// Pure policy tests for admin user management (no database, no session).
import { describe, expect, it } from "vitest";
import { evaluateRoleChange, evaluateStatusChange, isAssignableRole } from "@/server/authz/user-management";
import {
  AdminInputError,
  parseAdminUserListQuery,
  parseDateInput,
  parseUserId,
} from "@/server/services/admin-users";

const ACTOR = 1;
const OTHER = 2;

describe("isAssignableRole", () => {
  it("allows only mentor and admin", () => {
    expect(isAssignableRole("mentor")).toBe(true);
    expect(isAssignableRole("admin")).toBe(true);
  });

  it("rejects the base role and every reserved future role", () => {
    for (const role of ["learner", "super_admin", "content_manager", "instructor", "moderator", "analyst"]) {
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
    targetDisabled: false,
    activeAdminCount: 2,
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
      evaluateRoleChange({ ...base, targetRoles: ["learner", "admin"], role: "admin", grant: false, activeAdminCount: 2 }),
    ).toEqual({ allowed: true, changed: true });
  });

  it("refuses to revoke the last active admin", () => {
    expect(
      evaluateRoleChange({ ...base, targetRoles: ["admin"], role: "admin", grant: false, activeAdminCount: 1 }),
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
        activeAdminCount: 3,
      }),
    ).toEqual({ allowed: false, reason: "self_action" });
  });

  it("does not count a disabled admin as an active admin (revoking it is safe)", () => {
    expect(
      evaluateRoleChange({
        ...base,
        targetRoles: ["admin"],
        targetDisabled: true,
        role: "admin",
        grant: false,
        activeAdminCount: 1,
      }),
    ).toEqual({ allowed: true, changed: true });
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

describe("evaluateStatusChange", () => {
  const base = {
    actorId: ACTOR,
    targetId: OTHER,
    targetRoles: ["learner"],
    targetDisabled: false,
    activeAdminCount: 2,
  };

  it("disables an ordinary active account", () => {
    expect(evaluateStatusChange({ ...base, disable: true })).toEqual({ allowed: true, changed: true });
  });

  it("re-enables a disabled account", () => {
    expect(evaluateStatusChange({ ...base, targetDisabled: true, disable: false })).toEqual({
      allowed: true,
      changed: true,
    });
  });

  it("reports no-ops for an unchanged state", () => {
    expect(evaluateStatusChange({ ...base, disable: false })).toEqual({ allowed: true, changed: false });
    expect(evaluateStatusChange({ ...base, targetDisabled: true, disable: true })).toEqual({
      allowed: true,
      changed: false,
    });
  });

  it("refuses to disable yourself", () => {
    expect(evaluateStatusChange({ ...base, targetId: ACTOR, disable: true })).toEqual({
      allowed: false,
      reason: "self_action",
    });
  });

  it("refuses to disable the last active admin", () => {
    expect(
      evaluateStatusChange({ ...base, targetRoles: ["admin"], disable: true, activeAdminCount: 1 }),
    ).toEqual({ allowed: false, reason: "last_active_admin" });
  });

  it("allows disabling an admin while another active admin exists", () => {
    expect(
      evaluateStatusChange({ ...base, targetRoles: ["admin"], disable: true, activeAdminCount: 2 }),
    ).toEqual({ allowed: true, changed: true });
  });

  it("allows re-enabling an admin even when they are the only one (restores access)", () => {
    expect(
      evaluateStatusChange({ ...base, targetRoles: ["admin"], targetDisabled: true, disable: false, activeAdminCount: 0 }),
    ).toEqual({ allowed: true, changed: true });
  });
});

describe("parseAdminUserListQuery", () => {
  it("accepts an empty query with safe defaults", () => {
    const parsed = parseAdminUserListQuery({});
    expect(parsed).toEqual({ search: "", role: null, sort: "newest", joinedFrom: null, joinedTo: null, page: 1, pageSize: 20 });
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
    expect(() => parseAdminUserListQuery({ role: "super_admin" })).toThrow(AdminInputError);
    expect(() => parseAdminUserListQuery({ role: "admin OR 1=1" })).toThrow(AdminInputError);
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
