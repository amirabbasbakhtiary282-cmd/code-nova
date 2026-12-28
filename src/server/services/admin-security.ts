// Audit-log viewer for /admin/security. Permission: admin:security:view.
//
// Bounded, paginated, newest-first. The action-prefix filter is validated
// against a strict allowlist before it reaches the query builder (and again
// stripped of LIKE wildcards inside the repository).
import { can, type AdminPermission } from "@/server/authz/permissions";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";
import type { AuditLogPage } from "@/server/repositories/types";

export class AdminPermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminPermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminPermissionError(permission);
}

export const SECURITY_PAGE_SIZE = 25;
const MAX_PAGE = 10_000;
const ACTION_PREFIX_RE = /^[a-z0-9._-]{1,64}$/;

export interface ParsedSecurityQuery {
  actionPrefix: string | null;
  page: number;
  perPage: number;
}

export class AdminInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminInputError";
  }
}

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

export function parseSecurityQuery(params: RawSearchParams): ParsedSecurityQuery {
  const prefixRaw = firstValue(params.action).trim().toLowerCase();
  if (prefixRaw && !ACTION_PREFIX_RE.test(prefixRaw)) {
    throw new AdminInputError("فیلتر نوع رویداد معتبر نیست.");
  }
  const pageRaw = firstValue(params.page).trim();
  let page = 1;
  if (pageRaw) {
    if (!/^\d{1,5}$/.test(pageRaw)) throw new AdminInputError("صفحه معتبر نیست.");
    page = Number(pageRaw);
    if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) throw new AdminInputError("صفحه معتبر نیست.");
  }
  return { actionPrefix: prefixRaw || null, page, perPage: SECURITY_PAGE_SIZE };
}

export async function listAuditEvents(actor: AuthorizedAdmin, params: RawSearchParams): Promise<AuditLogPage> {
  assertCan(actor, "admin:security:view");
  const query = parseSecurityQuery(params);
  return getRepositories().audit.list({
    actionPrefix: query.actionPrefix ?? undefined,
    page: query.page,
    perPage: query.perPage,
  });
}
