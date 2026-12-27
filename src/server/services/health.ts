// Public shape of GET /api/health.
//
// A health endpoint is reachable by anyone who can reach the app, so the body
// is deliberately minimal: whether the service is up and whether the database
// answered. It never contains the database host, port, name, driver list, SQL
// error text or any credential-bearing detail — those stay server-side logs and
// in the local `npm run db:status` output.
import type { DbProbe } from "@/db/pg";

export interface PublicHealthReport {
  ok: boolean;
  service: "codenova";
  reachable: boolean;
  latencyMs: number;
  checkedAt: string;
}

/**
 * `ok` requires both a live connection and an applied schema, so a deploy that
 * forgot `npm run db:migrate` reports unhealthy instead of "green but broken".
 */
export function toPublicHealthReport(probe: DbProbe, now: Date = new Date()): PublicHealthReport {
  return {
    ok: probe.reachable && probe.schemaReady,
    service: "codenova",
    reachable: probe.reachable,
    latencyMs: probe.latencyMs,
    checkedAt: now.toISOString(),
  };
}
