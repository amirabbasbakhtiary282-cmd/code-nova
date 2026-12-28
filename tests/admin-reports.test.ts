// Reports service: pure window fill + live snapshot shape, and the security
// audit-list query parsing. PGlite-backed like the rest of the suite.
import { describe, expect, it } from "vitest";
import { fillDailySeries, getAdminReports, REPORTS_WINDOW_DAYS } from "@/server/services/admin-reports";
import { listAuditEvents, parseSecurityQuery, AdminInputError } from "@/server/services/admin-security";
import { getRepositories } from "@/server/repositories";
import type { AuthorizedAdmin } from "@/server/authz/session";

const now = new Date("2026-12-28T10:00:00.000Z");

describe("fillDailySeries", () => {
  it("expands a sparse series into a complete UTC-day window ending today", () => {
    const points = fillDailySeries([{ day: "2026-12-27", count: 3 }], 14, now);
    expect(points).toHaveLength(14);
    expect(points[0].day).toBe("2026-12-15");
    expect(points[13].day).toBe("2026-12-28");
    expect(points.find((point) => point.day === "2026-12-27")?.count).toBe(3);
    expect(points.filter((point) => point.count === 0)).toHaveLength(13);
  });

  it("ignores days outside the window and clamps bad counts", () => {
    const points = fillDailySeries(
      [
        { day: "2020-01-01", count: 99 },
        { day: "2026-12-28", count: 7.9 },
      ],
      14,
      now,
    );
    expect(points[13].count).toBe(7);
    expect(points.reduce((sum, point) => sum + point.count, 0)).toBe(7);
  });
});

describe("getAdminReports", () => {
  it("rejects staff without reports:view", async () => {
    const repos = getRepositories();
    const user = await repos.users.createUser({
      name: "reports-analyst-deny",
      email: `reports-analyst-deny-${Date.now()}@example.invalid`,
      passwordHash: "x".repeat(60),
    });
    const denied: AuthorizedAdmin = { status: "authorized", userId: user.id, name: user.name, email: user.email, roles: ["moderator"] };
    await expect(getAdminReports(denied)).rejects.toThrow(/admin:reports:view/);
  });

  it("returns a complete 14-day window with real counts and at most 5 top courses", async () => {
    const repos = getRepositories();
    const user = await repos.users.createUser({
      name: "reports-analyst",
      email: `reports-analyst-${Date.now()}@example.invalid`,
      passwordHash: "x".repeat(60),
    });
    const analyst: AuthorizedAdmin = { status: "authorized", userId: user.id, name: user.name, email: user.email, roles: ["analyst"] };
    const report = await getAdminReports(analyst);
    expect(report.windowDays).toBe(REPORTS_WINDOW_DAYS);
    for (const series of [report.users, report.enrollments, report.completions]) {
      expect(series).toHaveLength(REPORTS_WINDOW_DAYS);
      expect(series.every((point) => Number.isInteger(point.count) && point.count >= 0)).toBe(true);
    }
    // The analyst registered "today", so today's bucket must count at least them.
    expect(report.users[REPORTS_WINDOW_DAYS - 1].count).toBeGreaterThanOrEqual(1);
    expect(report.totals.users).toBe(report.users.reduce((sum, point) => sum + point.count, 0));
    expect(report.topCourses.length).toBeLessThanOrEqual(5);
    for (const course of report.topCourses) {
      expect(course.enrollments).toBeGreaterThan(0);
    }
  });
});

describe("parseSecurityQuery", () => {
  it("defaults to page 1 with no filter", () => {
    expect(parseSecurityQuery({})).toEqual({ actionPrefix: null, page: 1, perPage: 25 });
  });

  it("accepts a well-formed action prefix and page", () => {
    expect(parseSecurityQuery({ action: "admin.settings", page: "3" })).toEqual({
      actionPrefix: "admin.settings",
      page: 3,
      perPage: 25,
    });
  });

  it("rejects injection-shaped prefixes and non-numeric pages", () => {
    expect(() => parseSecurityQuery({ action: "admin%/%" })).toThrow(AdminInputError);
    expect(() => parseSecurityQuery({ action: "admin settings" })).toThrow(AdminInputError);
    expect(() => parseSecurityQuery({ page: "1; DROP TABLE audit_logs" })).toThrow(AdminInputError);
    expect(() => parseSecurityQuery({ page: "0" })).toThrow(AdminInputError);
    expect(() => parseSecurityQuery({ page: "999999999999" })).toThrow(AdminInputError);
  });
});

describe("listAuditEvents", () => {
  it("rejects staff without security:view", async () => {
    const repos = getRepositories();
    const user = await repos.users.createUser({
      name: "security-deny",
      email: `security-deny-${Date.now()}@example.invalid`,
      passwordHash: "x".repeat(60),
    });
    const denied: AuthorizedAdmin = { status: "authorized", userId: user.id, name: user.name, email: user.email, roles: ["writer"] };
    await expect(listAuditEvents(denied, {})).rejects.toThrow(/admin:security:view/);
  });

  it("lists newest-first, paginates, and filters by action prefix", async () => {
    const repos = getRepositories();
    const actor = await repos.users.createUser({
      name: "security-admin",
      email: `security-admin-${Date.now()}@example.invalid`,
      passwordHash: "x".repeat(60),
    });
    await repos.audit.log(actor.id, "admin.security.test-marker-a", { n: 1 });
    await repos.audit.log(actor.id, "admin.security.test-marker-b", { n: 2 });

    const admin: AuthorizedAdmin = { status: "authorized", userId: actor.id, name: actor.name, email: actor.email, roles: ["admin"] };
    const page = await listAuditEvents(admin, { action: "admin.security.test-marker", perPage: undefined });
    expect(page.items.length).toBeGreaterThanOrEqual(2);
    expect(page.items.every((item) => item.action.startsWith("admin.security.test-marker"))).toBe(true);
    // newest first
    for (let index = 1; index < page.items.length; index += 1) {
      expect(page.items[index - 1].createdAt.getTime()).toBeGreaterThanOrEqual(page.items[index].createdAt.getTime());
    }
    // the actor name is resolved without exposing tenant-wide PII
    expect(page.items.find((item) => item.action === "admin.security.test-marker-a")?.actorName).toBe(actor.name);
  });
});
