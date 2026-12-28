// Aggregate reports for /admin/reports. Permission: admin:reports:view.
//
// Every number is a real COUNT/GROUP BY over the live database, bucketed by
// UTC day. Missing days render as zero — nothing is estimated and no fake
// series is ever drawn. No per-user data leaves the repository layer.
import { can, type AdminPermission } from "@/server/authz/permissions";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";
import type { DailyCount } from "@/server/repositories/types";

export class AdminPermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminPermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminPermissionError(permission);
}

export const REPORTS_WINDOW_DAYS = 14;

export interface DailySeriesPoint {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  count: number;
}

export interface ReportsSnapshot {
  windowDays: number;
  generatedAt: string;
  users: DailySeriesPoint[];
  enrollments: DailySeriesPoint[];
  completions: DailySeriesPoint[];
  totals: {
    users: number;
    enrollments: number;
    completions: number;
  };
  topCourses: Array<{ slug: string; title: string; enrollments: number }>;
}

/**
 * Expands a sparse {day → count} series into a complete UTC-day window ending
 * today, filling absent days with 0. Pure and exported for tests.
 */
export function fillDailySeries(sparse: readonly DailyCount[], windowDays: number, now: Date = new Date()): DailySeriesPoint[] {
  const byDay = new Map(sparse.map((point) => [point.day, Math.max(0, Math.trunc(point.count))]));
  const points: DailySeriesPoint[] = [];
  for (let offset = windowDays - 1; offset >= 0; offset -= 1) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    const key = day.toISOString().slice(0, 10);
    points.push({ day: key, count: byDay.get(key) ?? 0 });
  }
  return points;
}

export async function getAdminReports(actor: AuthorizedAdmin): Promise<ReportsSnapshot> {
  assertCan(actor, "admin:reports:view");
  const snapshot = await getRepositories().admin.getReportsSnapshot();
  const users = fillDailySeries(snapshot.users, REPORTS_WINDOW_DAYS);
  const enrollments = fillDailySeries(snapshot.enrollments, REPORTS_WINDOW_DAYS);
  const completions = fillDailySeries(snapshot.completions, REPORTS_WINDOW_DAYS);
  const sum = (points: DailySeriesPoint[]) => points.reduce((total, point) => total + point.count, 0);
  return {
    windowDays: REPORTS_WINDOW_DAYS,
    generatedAt: new Date().toISOString(),
    users,
    enrollments,
    completions,
    totals: { users: sum(users), enrollments: sum(enrollments), completions: sum(completions) },
    topCourses: snapshot.topCourses,
  };
}
