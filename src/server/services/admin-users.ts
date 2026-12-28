// Admin user-management use cases (phase 2).
//
// Layering: pages, server actions and API routes call these functions with an
// AuthorizedAdmin object produced by the server guard (src/server/authz/session.ts).
// Each function re-checks the fine-grained permission with the central policy,
// validates every input against an allowlist, and delegates the write to the
// repository, which performs the transactional rules. Nothing here trusts a
// role, user id or status sent by the client beyond validating its shape.
import { can, KNOWN_ROLES, type AdminPermission } from "@/server/authz/permissions";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { isAssignableRole, type AssignableRole } from "@/server/authz/user-management";
import { getRepositories } from "@/server/repositories";
import type { AdminUserMutationResult, AdminUserRow, AdminUserSort, AdminUserStatusFilter } from "@/server/repositories";

export const ADMIN_USERS_PAGE_SIZE = 20;
const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE = 10_000;
const MAX_USER_ID = 2_147_483_647;

/** Input that is malformed or outside the allowlist. Mapped to HTTP 400 / a form error. */
export class AdminInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminInputError";
  }
}

export class AdminPermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminPermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminPermissionError(permission);
}

export const ADMIN_USER_SORTS = ["newest", "oldest", "name", "email"] as const satisfies readonly AdminUserSort[];
export const ADMIN_USER_STATUSES = ["all", "enabled", "disabled"] as const satisfies readonly AdminUserStatusFilter[];

export interface AdminUserListFilters {
  search: string;
  role: string;
  joinedFrom: string;
  joinedTo: string;
  sort: string;
  status: string;
  page: number;
}

export interface ParsedAdminUserListQuery {
  sort: AdminUserSort;
  search: string;
  role: (typeof KNOWN_ROLES)[number] | null;
  joinedFrom: Date | null;
  joinedTo: Date | null;
  status: AdminUserStatusFilter;
  page: number;
  pageSize: number;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

/** Parses a strict YYYY-MM-DD date to UTC midnight; rejects impossible dates (2026-02-31). */
export function parseDateInput(raw: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return null;
  return date;
}

/**
 * Turns URL search params into a validated query. Anything outside the
 * allowlist is an AdminInputError; nothing is silently coerced into a broader
 * query (for example an unknown role never becomes "all roles").
 */
export function parseAdminUserListQuery(params: RawSearchParams): ParsedAdminUserListQuery {
  const search = firstValue(params.q).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (search.length > MAX_SEARCH_LENGTH) {
    throw new AdminInputError(`عبارت جست‌وجو حداکثر ${MAX_SEARCH_LENGTH} نویسه می‌تواند باشد.`);
  }

  const roleRaw = firstValue(params.role).trim();
  let role: ParsedAdminUserListQuery["role"] = null;
  if (roleRaw) {
    const match = (KNOWN_ROLES as readonly string[]).find((known) => known === roleRaw);
    if (!match) throw new AdminInputError("نقش انتخاب‌شده معتبر نیست.");
    role = match as (typeof KNOWN_ROLES)[number];
  }

  const fromRaw = firstValue(params.from).trim();
  const toRaw = firstValue(params.to).trim();
  const joinedFrom = fromRaw ? parseDateInput(fromRaw) : null;
  const toDay = toRaw ? parseDateInput(toRaw) : null;
  if (fromRaw && !joinedFrom) throw new AdminInputError("تاریخ شروع عضویت معتبر نیست.");
  if (toRaw && !toDay) throw new AdminInputError("تاریخ پایان عضویت معتبر نیست.");
  // The end date is inclusive in the UI; the repository wants an exclusive bound.
  const joinedTo = toDay ? new Date(toDay.getTime() + 24 * 60 * 60 * 1000) : null;
  if (joinedFrom && joinedTo && joinedFrom.getTime() >= joinedTo.getTime()) {
    throw new AdminInputError("تاریخ شروع نباید بعد از تاریخ پایان باشد.");
  }

  const sortRaw = firstValue(params.sort).trim();
  let sort: AdminUserSort = "newest";
  if (sortRaw) {
    const match = (ADMIN_USER_SORTS as readonly string[]).find((known) => known === sortRaw);
    if (!match) throw new AdminInputError("ترتیب انتخاب‌شده معتبر نیست.");
    sort = match as AdminUserSort;
  }

  const statusRaw = firstValue(params.status).trim();
  let status: AdminUserStatusFilter = "all";
  if (statusRaw) {
    const match = (ADMIN_USER_STATUSES as readonly string[]).find((known) => known === statusRaw);
    if (!match) throw new AdminInputError("وضعیت انتخاب‌شده معتبر نیست.");
    status = match as AdminUserStatusFilter;
  }

  const pageRaw = firstValue(params.page).trim();
  let page = 1;
  if (pageRaw) {
    if (!/^\d{1,5}$/.test(pageRaw)) throw new AdminInputError("شماره صفحه معتبر نیست.");
    page = Math.min(Math.max(Number(pageRaw), 1), MAX_PAGE);
  }

  return { search, role, sort, joinedFrom, joinedTo, status, page, pageSize: ADMIN_USERS_PAGE_SIZE };
}

/** Validates a user id coming from a URL or form. Never trusts raw strings. */
export function parseUserId(raw: unknown): number {
  const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,10}$/.test(value)) throw new AdminInputError("شناسه کاربر معتبر نیست.");
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0 || id > MAX_USER_ID) {
    throw new AdminInputError("شناسه کاربر معتبر نیست.");
  }
  return id;
}

export interface AdminUserListPage {
  items: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listAdminUsers(actor: AuthorizedAdmin, params: RawSearchParams): Promise<AdminUserListPage> {
  assertCan(actor, "admin:users:view");
  const query = parseAdminUserListQuery(params);
  const { items, total } = await getRepositories().adminUsers.listUsers({
    search: query.search,
    role: query.role,
    sort: query.sort,
    joinedFrom: query.joinedFrom,
    joinedTo: query.joinedTo,
    status: query.status,
    page: query.page,
    pageSize: query.pageSize,
  });
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function getAdminUser(actor: AuthorizedAdmin, rawId: unknown): Promise<AdminUserRow | null> {
  assertCan(actor, "admin:users:view");
  const id = parseUserId(rawId);
  return getRepositories().adminUsers.getUser(id);
}

export type AdminUserChangeOutcome =
  | { ok: true; changed: boolean; user: AdminUserRow; message: string }
  | {
      ok: false;
      message: string;
      reason: "not_found" | "not_assignable" | "self_action" | "last_active_admin" | "requires_super_admin";
    };

export const ROLE_LABELS: Record<AssignableRole, string> = {
  mentor: "مربی",
  admin: "مدیر",
  content_manager: "مدیر محتوا",
  writer: "نویسنده",
  reviewer: "بازبین",
  instructor: "مدرس",
  moderator: "مدیر محتوای اجتماعی",
  analyst: "تحلیل‌گر",
};

type DenialReason = Extract<AdminUserMutationResult, { ok: false }>["reason"];

const DENIAL_MESSAGES: Record<DenialReason, string> = {
  not_found: "کاربر پیدا نشد.",
  not_assignable: "این نقش از پنل قابل تغییر نیست.",
  self_action: "برای جلوگیری از قفل‌شدن حساب، نمی‌توانید نقش مدیر خودتان را تغییر دهید.",
  last_active_admin: "این کاربر آخرین مدیر سیستم است؛ ابتدا مدیر دیگری تعیین کنید.",
};

function toOutcome(result: AdminUserMutationResult, success: (changed: boolean) => string): AdminUserChangeOutcome {
  if (!result.ok) {
    return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  }
  return {
    ok: true,
    changed: result.changed,
    user: result.user,
    message: success(result.changed),
  };
}

/** Grants or revokes an assignable role. Other roles are rejected before any write. */
export async function changeUserRole(
  actor: AuthorizedAdmin,
  input: { targetId: unknown; role: unknown; grant: boolean },
): Promise<AdminUserChangeOutcome> {
  assertCan(actor, "admin:users:manage");
  const targetId = parseUserId(input.targetId);
  if (!isAssignableRole(input.role)) {
    return { ok: false, reason: "not_assignable", message: DENIAL_MESSAGES.not_assignable };
  }
  const role = input.role;
  // Granting or revoking the `admin` role is the one privilege-escalation path
  // in the panel: it requires the super-admin-only roles:manage permission,
  // never plain users:manage.
  if (role === "admin" && !can(actor.roles, "admin:roles:manage")) {
    return {
      ok: false,
      reason: "requires_super_admin",
      message: "تغییر نقش «مدیر» فقط برای مدیر ارشد مجاز است.",
    };
  }
  const result = await getRepositories().adminUsers.grantOrRevokeRole({
    actorId: actor.userId,
    targetId,
    role,
    grant: input.grant,
  });
  const label = ROLE_LABELS[role];
  return toOutcome(result, (changed) => {
    if (!changed) return "این کاربر از قبل همین وضعیت نقش را داشت؛ تغییری ایجاد نشد.";
    return input.grant ? `نقش ${label} به کاربر داده شد.` : `نقش ${label} از کاربر گرفته شد.`;
  });
}

const ACCOUNT_STATUS_DENIAL_MESSAGES: Record<Extract<AdminUserMutationResult, { ok: false }>["reason"], string> = {
  not_found: "کاربر پیدا نشد.",
  not_assignable: "این عملیات روی این حساب مجاز نیست.",
  self_action: "نمی‌توانید وضعیت حساب خودتان را تغییر دهید؛ برای جلوگیری از قفل‌شدن حساب، از مدیر دیگری بخواهید.",
  last_active_admin: "این کاربر آخرین مدیر فعال سیستم است؛ ابتدا مدیر دیگری تعیین یا فعال کنید.",
};

/**
 * Disables or re-enables an account. The target id is validated; the actor is
 * taken from the session only; the decision (no self-lockout, last enabled
 * admin) is made inside the repository transaction with the shared advisory
 * lock, and both success and denial are audited there.
 */
export async function changeAccountStatus(
  actor: AuthorizedAdmin,
  input: { targetId: unknown; disabled: boolean },
): Promise<AdminUserChangeOutcome> {
  assertCan(actor, "admin:users:manage");
  const targetId = parseUserId(input.targetId);
  const result = await getRepositories().adminUsers.setAccountDisabled({
    actorId: actor.userId,
    targetId,
    disabled: input.disabled,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason, message: ACCOUNT_STATUS_DENIAL_MESSAGES[result.reason] };
  }
  return {
    ok: true,
    changed: result.changed,
    user: result.user,
    message: input.disabled
      ? result.changed
        ? "حساب غیرفعال شد؛ این کاربر دیگر نمی‌تواند وارد شود یا از امکانات استفاده کند."
        : "این حساب از قبل غیرفعال بود؛ تغییری ایجاد نشد."
      : result.changed
        ? "حساب دوباره فعال شد؛ کاربر می‌تواند وارد شود."
        : "این حساب از قبل فعال بود؛ تغییری ایجاد نشد.",
  };
}
