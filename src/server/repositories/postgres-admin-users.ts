// PostgreSQL implementation of the admin user-management repository.
//
// Concurrency model for every write:
//   1. one transaction;
//   2. a transaction-scoped advisory lock (ADMIN_GUARD_LOCK) that serializes
//      all admin-role writes, so two admins demoting each
//      other at the same moment cannot both pass the "last active admin" check;
//   3. the target row and the active-admin count are read INSIDE the lock;
//   4. the pure policy decides, the write and its audit_logs row commit
//      together (a denial is audited too, but changes nothing).
//
// Every query is parameterized by Drizzle. The free-text search is escaped
// for LIKE, so user input can never change the shape of the SQL.
import { and, asc, count, desc, eq, exists, gte, ilike, inArray, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import type { AppPgDatabase } from "@/db/pg-types";
import * as schema from "@/db/schema.pg";
import { ADMIN_ROLE, normalizeRoles } from "@/server/authz/permissions";
import { evaluateAccountStatus, evaluateRoleChange, isAssignableRole } from "@/server/authz/user-management";
import type {
  AdminUserListQuery,
  AdminUserListResult,
  AdminUserMutationResult,
  AdminUserRepository,
  AdminUserRow,
  AdminUserSort,
} from "./types";

/** Arbitrary but fixed key for the admin-guard advisory lock (bigint-safe int). */
const ADMIN_GUARD_LOCK = 724_101;

/** Stable presentation order for roles: base role first, then the rest alphabetically. */
const ROLE_ORDER = ["learner", "mentor", "admin"];

function sortRoles(roles: string[]): string[] {
  const rank = (role: string) => {
    const index = ROLE_ORDER.indexOf(role);
    return index === -1 ? ROLE_ORDER.length : index;
  };
  return [...roles].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Escapes LIKE wildcards so a search for "100%" or "a_b" matches literally. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toRow(user: schema.UserRow, roles: readonly string[]): AdminUserRow {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roles: sortRoles(normalizeRoles([...roles])),
    disabledAt: user.disabledAt ?? null,
    createdAt: user.createdAt,
  };
}

async function rolesFor(db: AppPgDatabase, userIds: readonly number[]): Promise<Map<number, string[]>> {
  const byUser = new Map<number, string[]>();
  if (userIds.length === 0) return byUser;
  const rows = await db
    .select({ userId: schema.userRoles.userId, role: schema.userRoles.role })
    .from(schema.userRoles)
    .where(inArray(schema.userRoles.userId, [...userIds]));
  for (const row of rows) {
    const list = byUser.get(row.userId) ?? [];
    list.push(row.role);
    byUser.set(row.userId, list);
  }
  return byUser;
}

async function loadUser(db: AppPgDatabase, userId: number): Promise<AdminUserRow | null> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) return null;
  const roles = (await rolesFor(db, [userId])).get(userId) ?? [];
  return toRow(user, roles);
}

/** Accounts that hold the admin role. Must be read inside the lock. */
async function countAdmins(db: AppPgDatabase): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(schema.users)
    .where(
      exists(
        db
          .select({ one: sql`1` })
          .from(schema.userRoles)
          .where(and(eq(schema.userRoles.userId, schema.users.id), eq(schema.userRoles.role, ADMIN_ROLE))),
      ),
    );
  return toCount(row?.value);
}

/**
 * Accounts that hold the admin role AND are currently enabled (not disabled).
 * Read inside the same lock as the write; used by the account-disable rule,
 * which only counts accounts that could still administer the system.
 */
async function countEnabledAdmins(db: AppPgDatabase): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(schema.users)
    .where(
      and(
        isNull(schema.users.disabledAt),
        exists(
          db
            .select({ one: sql`1` })
            .from(schema.userRoles)
            .where(and(eq(schema.userRoles.userId, schema.users.id), eq(schema.userRoles.role, ADMIN_ROLE))),
        ),
      ),
    );
  return toCount(row?.value);
}

async function lockAdminGuard(db: AppPgDatabase): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
}

async function writeAudit(
  db: AppPgDatabase,
  actorId: number,
  action: string,
  meta: Record<string, unknown>,
): Promise<void> {
  // The actor is stored in user_id; the target and the operation details go to
  // meta. meta never contains emails, names or password material.
  await db.insert(schema.auditLogs).values({ userId: actorId, action, meta: JSON.stringify(meta) });
}

/** Fixed ORDER BY per allowed sort. `id` is always the last key, so pages are stable. */
function orderFor(sort: AdminUserSort): SQL[] {
  switch (sort) {
    case "oldest":
      return [asc(schema.users.createdAt), asc(schema.users.id)];
    case "name":
      return [asc(schema.users.name), asc(schema.users.id)];
    case "email":
      return [asc(schema.users.email), asc(schema.users.id)];
    case "newest":
    default:
      return [desc(schema.users.createdAt), desc(schema.users.id)];
  }
}

function buildListConditions(query: AdminUserListQuery): SQL[] {
  const conditions: SQL[] = [];

  const term = query.search.trim();
  if (term) {
    const pattern = `%${escapeLike(term)}%`;
    const matches: SQL[] = [
      ilike(schema.users.name, pattern),
      ilike(schema.users.email, pattern),
    ];
    if (/^\d{1,9}$/.test(term)) {
      matches.push(eq(schema.users.id, Number(term)));
    }
    const combined = or(...matches);
    if (combined) conditions.push(combined);
  }

  if (query.role) {
    // Parenthesized explicitly: a bare `exists sql` is a syntax error.
    conditions.push(
      sql`exists (select 1 from ${schema.userRoles} where ${schema.userRoles.userId} = ${schema.users.id} and ${schema.userRoles.role} = ${query.role})`,
    );
  }

  if (query.joinedFrom) conditions.push(gte(schema.users.createdAt, query.joinedFrom));
  if (query.joinedTo) conditions.push(lt(schema.users.createdAt, query.joinedTo));

  if (query.status === "enabled") conditions.push(isNull(schema.users.disabledAt));
  else if (query.status === "disabled") conditions.push(isNotNull(schema.users.disabledAt));

  return conditions;
}

export function createPgAdminUserRepository(): AdminUserRepository {
  return {
    async listUsers(query): Promise<AdminUserListResult> {
      const db = await getPgDb();
      const conditions = buildListConditions(query);
      const where = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await db.select({ value: count() }).from(schema.users).where(where);
      const users = await db
        .select()
        .from(schema.users)
        .where(where)
        .orderBy(...orderFor(query.sort))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);

      const roles = await rolesFor(
        db,
        users.map((user) => user.id),
      );
      return {
        total: toCount(totalRow?.value),
        items: users.map((user) => toRow(user, roles.get(user.id) ?? [])),
      };
    },

    async getUser(userId) {
      if (!Number.isInteger(userId) || userId <= 0) return null;
      const db = await getPgDb();
      return loadUser(db, userId);
    },

    async grantOrRevokeRole({ actorId, targetId, role, grant }): Promise<AdminUserMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const target = await loadUser(txDb, targetId);
        if (!target) return { ok: false, reason: "not_found" };

        const decision = evaluateRoleChange({
          actorId,
          targetId,
          targetRoles: target.roles,
          role,
          grant,
          adminCount: await countAdmins(txDb),
        });

        const operation = grant ? "role.grant" : "role.revoke";
        if (!decision.allowed) {
          await writeAudit(txDb, actorId, "admin.user.denied", {
            operation,
            targetUserId: targetId,
            role,
            reason: decision.reason,
          });
          return { ok: false, reason: decision.reason };
        }

        if (decision.changed) {
          if (grant) {
            if (!isAssignableRole(role)) throw new Error("role must be checked before writing");
            await txDb
              .insert(schema.userRoles)
              .values({ userId: targetId, role })
              .onConflictDoNothing();
          } else {
            await txDb
              .delete(schema.userRoles)
              .where(and(eq(schema.userRoles.userId, targetId), eq(schema.userRoles.role, role)));
          }
          await writeAudit(txDb, actorId, `admin.user.${operation}`, { targetUserId: targetId, role });
        }

        const updated = await loadUser(txDb, targetId);
        if (!updated) throw new Error("target user vanished inside a transaction");
        return { ok: true, changed: decision.changed, user: updated };
      });
    },

    async setAccountDisabled({ actorId, targetId, disabled }): Promise<AdminUserMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await lockAdminGuard(txDb);

        const target = await loadUser(txDb, targetId);
        if (!target) return { ok: false, reason: "not_found" };

        // Only enabled+admin accounts may hold the panel open; a disabled
        // admin no longer counts towards the "last administrator" floor.
        const enabledAdminCount = disabled ? await countEnabledAdmins(txDb) : 0;
        const decision = evaluateAccountStatus({
          actorId,
          targetId,
          targetRoles: target.roles,
          targetDisabledAt: target.disabledAt,
          enabledAdminCount,
          disabled,
        });

        const operation = disabled ? "account.disable" : "account.enable";
        if (!decision.allowed) {
          await writeAudit(txDb, actorId, "admin.user.denied", {
            operation,
            targetUserId: targetId,
            reason: decision.reason,
          });
          return { ok: false, reason: decision.reason };
        }

        if (decision.changed) {
          await txDb
            .update(schema.users)
            .set({ disabledAt: disabled ? new Date() : null })
            .where(eq(schema.users.id, targetId));
          await writeAudit(txDb, actorId, `admin.user.${operation}`, { targetUserId: targetId, disabled });
        }

        const updated = await loadUser(txDb, targetId);
        if (!updated) throw new Error("target user vanished inside a transaction");
        return { ok: true, changed: decision.changed, user: updated };
      });
    },
  };
}
