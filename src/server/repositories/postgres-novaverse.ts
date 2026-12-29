// PostgreSQL implementation of the NovaVerse repository.
//
// Two rules shape every method here:
//   1. The database is the final guard. XP events, quest claims, achievement
//      unlocks, boss steps and inventory grants all rely on UNIQUE indexes and
//      `ON CONFLICT DO NOTHING`, so a replayed request (or two concurrent
//      requests) can never double-award.
//   2. Reads are scoped. Leagues show anonymised names unless the owner opted
//      in (`share_profile`), friend lookups are exact-match only, and blocked
//      pairs are never suggested back to each other.
import { and, count, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import type {
  NovaVerseAwardResult,
  NovaVerseBossStepRecord,
  NovaVerseClaimRecord,
  NovaVerseDuelRecord,
  NovaVerseFriendRequestRow,
  NovaVerseFriendRow,
  NovaVerseInventoryRecord,
  NovaVerseJoinSquadResult,
  NovaVerseLeagueEntryRecord,
  NovaVerseProfileRecord,
  NovaVerseRepository,
  NovaVerseSkillRecord,
  NovaVerseSourceCount,
  NovaVerseSquadMemberRow,
  NovaVerseSquadRecord,
  NovaVerseStandingRow,
  NovaVerseXpEventInput,
  NovaVerseXpEventRecord,
} from "./types";

type Db = Awaited<ReturnType<typeof getPgDb>>;

function toProfile(row: schema.NovaVerseProfileRow): NovaVerseProfileRecord {
  return {
    userId: row.userId,
    xpTotal: row.xpTotal,
    coins: row.coins,
    seasonId: row.seasonId,
    shareProfile: row.shareProfile,
    equippedTitle: row.equippedTitle,
    equippedFrame: row.equippedFrame,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toEvent(row: schema.NovaVerseXpEventRow): NovaVerseXpEventRecord {
  return {
    id: row.id,
    source: row.source,
    sourceKey: row.sourceKey,
    xp: row.xp,
    coins: row.coins,
    skillKey: row.skillKey,
    skillXp: row.skillXp,
    createdAt: row.createdAt,
  };
}

function toDuel(row: schema.NovaVerseDuelRow): NovaVerseDuelRecord {
  return {
    id: row.id,
    challengerId: row.challengerId,
    opponentId: row.opponentId,
    exerciseSlug: row.exerciseSlug,
    status: row.status,
    deadline: row.deadline,
    challengerPassedAt: row.challengerPassedAt,
    opponentPassedAt: row.opponentPassedAt,
    winnerId: row.winnerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toSquad(row: schema.NovaVerseSquadRow): NovaVerseSquadRecord {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    ownerId: row.ownerId,
    createdAt: row.createdAt,
  };
}

/** Sum of XP/coins already awarded in a window (daily-cap bookkeeping). */
async function sumAwarded(tx: Db, userId: number, start: Date, end: Date | null): Promise<{ xp: number; coins: number }> {
  const clauses = [eq(schema.novaverseXpEvents.userId, userId), gte(schema.novaverseXpEvents.createdAt, start)];
  if (end) clauses.push(lt(schema.novaverseXpEvents.createdAt, end));
  const rows = await tx
    .select({
      xp: sql<number>`coalesce(sum(${schema.novaverseXpEvents.xp}), 0)::int`,
      coins: sql<number>`coalesce(sum(${schema.novaverseXpEvents.coins}), 0)::int`,
    })
    .from(schema.novaverseXpEvents)
    .where(and(...clauses));
  return { xp: Number(rows[0]?.xp ?? 0), coins: Number(rows[0]?.coins ?? 0) };
}

export function createPgNovaVerseRepository(): NovaVerseRepository {
  return {
    async ensureProfile(userId, seasonId) {
      const db = await getPgDb();
      await db
        .insert(schema.novaverseProfiles)
        .values({ userId, seasonId })
        .onConflictDoNothing({ target: schema.novaverseProfiles.userId });
      const rows = await db
        .select()
        .from(schema.novaverseProfiles)
        .where(eq(schema.novaverseProfiles.userId, userId))
        .limit(1);
      return toProfile(rows[0]);
    },

    async getProfile(userId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseProfiles)
        .where(eq(schema.novaverseProfiles.userId, userId))
        .limit(1);
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async updateProfileSettings(userId, patch) {
      const db = await getPgDb();
      const values: Partial<typeof schema.novaverseProfiles.$inferInsert> = { updatedAt: new Date() };
      if (patch.shareProfile !== undefined) values.shareProfile = patch.shareProfile;
      if (patch.equippedTitle !== undefined) values.equippedTitle = patch.equippedTitle;
      if (patch.equippedFrame !== undefined) values.equippedFrame = patch.equippedFrame;
      if (patch.seasonId !== undefined) values.seasonId = patch.seasonId;
      const rows = await db
        .update(schema.novaverseProfiles)
        .set(values)
        .where(eq(schema.novaverseProfiles.userId, userId))
        .returning();
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async awardXp(userId, events, limits) {
      const db = await getPgDb();
      const sanitized = events
        .filter((event) => Number.isFinite(event.xp) || Number.isFinite(event.coins))
        .map((event) => ({
          userId,
          source: event.source,
          sourceKey: event.sourceKey.slice(0, 190),
          xp: Math.max(0, Math.min(5_000, Math.round(event.xp))),
          coins: Math.max(0, Math.min(2_000, Math.round(event.coins))),
          skillKey: event.skillKey ?? null,
          skillXp: Math.max(0, Math.min(5_000, Math.round(event.skillXp ?? 0))),
          createdAt: event.createdAt ?? new Date(),
        }));

      return db.transaction(async (tx) => {
        // Lock the profile row first: concurrent awards serialize here, which
        // is what makes the daily ceiling trustworthy.
        await tx
          .insert(schema.novaverseProfiles)
          .values({ userId, seasonId: "" })
          .onConflictDoNothing({ target: schema.novaverseProfiles.userId });
        const locked = await tx
          .select()
          .from(schema.novaverseProfiles)
          .where(eq(schema.novaverseProfiles.userId, userId))
          .for("update")
          .limit(1);
        const profile = locked[0];

        const already = await sumAwarded(tx, userId, limits.dayStart, null);
        let xpBudget = Math.max(0, limits.maxXp - already.xp);
        let coinBudget = Math.max(0, limits.maxCoins - already.coins);

        let awardedXp = 0;
        let awardedCoins = 0;
        let newEvents = 0;
        let clamped = false;
        const skillDeltas = new Map<string, number>();

        for (const event of sanitized) {
          const xp = Math.min(event.xp, xpBudget);
          const coins = Math.min(event.coins, coinBudget);
          if (xp < event.xp || coins < event.coins) clamped = true;
          const inserted = await tx
            .insert(schema.novaverseXpEvents)
            .values({ ...event, xp, coins })
            .onConflictDoNothing({
              target: [
                schema.novaverseXpEvents.userId,
                schema.novaverseXpEvents.source,
                schema.novaverseXpEvents.sourceKey,
              ],
            })
            .returning({ id: schema.novaverseXpEvents.id });
          if (inserted.length === 0) continue;
          newEvents += 1;
          awardedXp += xp;
          awardedCoins += coins;
          xpBudget -= xp;
          coinBudget -= coins;
          if (event.skillKey && event.skillXp > 0) {
            skillDeltas.set(event.skillKey, (skillDeltas.get(event.skillKey) ?? 0) + event.skillXp);
          }
        }

        for (const [skillKey, skillXp] of skillDeltas) {
          await tx
            .insert(schema.novaverseSkills)
            .values({ userId, skillKey, xp: skillXp })
            .onConflictDoUpdate({
              target: [schema.novaverseSkills.userId, schema.novaverseSkills.skillKey],
              set: {
                xp: sql`${schema.novaverseSkills.xp} + ${skillXp}`,
                updatedAt: new Date(),
              },
            });
        }

        let nextXp = profile?.xpTotal ?? 0;
        let nextCoins = profile?.coins ?? 0;
        if (awardedXp > 0 || awardedCoins > 0) {
          const updated = await tx
            .update(schema.novaverseProfiles)
            .set({
              xpTotal: sql`${schema.novaverseProfiles.xpTotal} + ${awardedXp}`,
              coins: sql`${schema.novaverseProfiles.coins} + ${awardedCoins}`,
              updatedAt: new Date(),
            })
            .where(eq(schema.novaverseProfiles.userId, userId))
            .returning({ xpTotal: schema.novaverseProfiles.xpTotal, coins: schema.novaverseProfiles.coins });
          nextXp = updated[0]?.xpTotal ?? nextXp + awardedXp;
          nextCoins = updated[0]?.coins ?? nextCoins + awardedCoins;
        }

        const result: NovaVerseAwardResult = {
          awardedXp,
          awardedCoins,
          newEvents,
          clampedByCap: clamped,
          xpTotal: nextXp,
          coins: nextCoins,
        };
        return result;
      });
    },

    async getXpTotals(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({
          xp: sql<number>`coalesce(sum(${schema.novaverseXpEvents.xp}), 0)::int`,
          coins: sql<number>`coalesce(sum(${schema.novaverseXpEvents.coins}), 0)::int`,
        })
        .from(schema.novaverseXpEvents)
        .where(eq(schema.novaverseXpEvents.userId, userId));
      return { xp: Number(rows[0]?.xp ?? 0), coins: Number(rows[0]?.coins ?? 0) };
    },

    async sumXpInRange(userId, start, end) {
      const db = await getPgDb();
      return sumAwarded(db, userId, start, end);
    },

    async listXpEvents(userId, start, end, limit = 50) {
      const db = await getPgDb();
      const clauses = [eq(schema.novaverseXpEvents.userId, userId), gte(schema.novaverseXpEvents.createdAt, start)];
      if (end) clauses.push(lt(schema.novaverseXpEvents.createdAt, end));
      const rows = await db
        .select()
        .from(schema.novaverseXpEvents)
        .where(and(...clauses))
        .orderBy(desc(schema.novaverseXpEvents.createdAt), desc(schema.novaverseXpEvents.id))
        .limit(Math.max(1, Math.min(200, limit)));
      return rows.map(toEvent);
    },

    async aggregateBySource(userId, start, end) {
      const db = await getPgDb();
      const clauses = [eq(schema.novaverseXpEvents.userId, userId), gte(schema.novaverseXpEvents.createdAt, start)];
      if (end) clauses.push(lt(schema.novaverseXpEvents.createdAt, end));
      const rows = await db
        .select({
          source: schema.novaverseXpEvents.source,
          count: sql<number>`count(*)::int`,
          xp: sql<number>`coalesce(sum(${schema.novaverseXpEvents.xp}), 0)::int`,
        })
        .from(schema.novaverseXpEvents)
        .where(and(...clauses))
        .groupBy(schema.novaverseXpEvents.source);
      const result: NovaVerseSourceCount[] = rows.map((row) => ({
        source: row.source,
        count: Number(row.count),
        xp: Number(row.xp),
      }));
      return result;
    },

    async listClaims(userId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseQuestClaims)
        .where(eq(schema.novaverseQuestClaims.userId, userId));
      const result: NovaVerseClaimRecord[] = rows.map((row) => ({
        questKey: row.questKey,
        periodKey: row.periodKey,
        xpAwarded: row.xpAwarded,
        coinsAwarded: row.coinsAwarded,
        claimedAt: row.claimedAt,
      }));
      return result;
    },

    async claimQuest(userId, input) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseQuestClaims)
        .values({
          userId,
          questKey: input.questKey,
          periodKey: input.periodKey,
          xpAwarded: input.xp,
          coinsAwarded: input.coins,
        })
        .onConflictDoNothing({
          target: [
            schema.novaverseQuestClaims.userId,
            schema.novaverseQuestClaims.questKey,
            schema.novaverseQuestClaims.periodKey,
          ],
        })
        .returning({ id: schema.novaverseQuestClaims.id });
      return inserted.length > 0;
    },

    async listUnlockedAchievements(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ key: schema.novaverseAchievements.achievementKey })
        .from(schema.novaverseAchievements)
        .where(eq(schema.novaverseAchievements.userId, userId));
      return rows.map((row) => row.key);
    },

    async unlockAchievement(userId, key) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseAchievements)
        .values({ userId, achievementKey: key })
        .onConflictDoNothing({
          target: [schema.novaverseAchievements.userId, schema.novaverseAchievements.achievementKey],
        })
        .returning({ id: schema.novaverseAchievements.id });
      return inserted.length > 0;
    },

    async purchaseItem(userId, itemKey, price, source) {
      const db = await getPgDb();
      const cost = Math.max(0, Math.round(price));
      return db.transaction(async (tx) => {
        const owned = await tx
          .select({ id: schema.novaverseInventory.id })
          .from(schema.novaverseInventory)
          .where(
            and(
              eq(schema.novaverseInventory.userId, userId),
              eq(schema.novaverseInventory.itemKey, itemKey),
            ),
          )
          .limit(1);
        if (owned.length > 0) return "owned" as const;

        const paid = await tx
          .update(schema.novaverseProfiles)
          .set({
            coins: sql`${schema.novaverseProfiles.coins} - ${cost}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.novaverseProfiles.userId, userId),
              gte(schema.novaverseProfiles.coins, cost),
            ),
          )
          .returning({ coins: schema.novaverseProfiles.coins });
        if (paid.length === 0) return "insufficient" as const;

        const granted = await tx
          .insert(schema.novaverseInventory)
          .values({ userId, itemKey, source })
          .onConflictDoNothing({
            target: [schema.novaverseInventory.userId, schema.novaverseInventory.itemKey],
          })
          .returning({ id: schema.novaverseInventory.id });
        if (granted.length === 0) {
          // Lost a race against another purchase: give the coins back.
          await tx
            .update(schema.novaverseProfiles)
            .set({
              coins: sql`${schema.novaverseProfiles.coins} + ${cost}`,
              updatedAt: new Date(),
            })
            .where(eq(schema.novaverseProfiles.userId, userId));
          return "owned" as const;
        }
        return "purchased" as const;
      });
    },

    async listInventory(userId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseInventory)
        .where(eq(schema.novaverseInventory.userId, userId))
        .orderBy(desc(schema.novaverseInventory.acquiredAt));
      const result: NovaVerseInventoryRecord[] = rows.map((row) => ({
        itemKey: row.itemKey,
        source: row.source,
        acquiredAt: row.acquiredAt,
      }));
      return result;
    },

    async grantItem(userId, itemKey, source) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseInventory)
        .values({ userId, itemKey, source })
        .onConflictDoNothing({
          target: [schema.novaverseInventory.userId, schema.novaverseInventory.itemKey],
        })
        .returning({ id: schema.novaverseInventory.id });
      return inserted.length > 0;
    },

    async listSkills(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ skillKey: schema.novaverseSkills.skillKey, xp: schema.novaverseSkills.xp })
        .from(schema.novaverseSkills)
        .where(eq(schema.novaverseSkills.userId, userId));
      const result: NovaVerseSkillRecord[] = rows.map((row) => ({ skillKey: row.skillKey, xp: row.xp }));
      return result;
    },

    async getLeagueEntry(userId, weekKeyValue) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseLeagueEntries)
        .where(
          and(
            eq(schema.novaverseLeagueEntries.userId, userId),
            eq(schema.novaverseLeagueEntries.weekKey, weekKeyValue),
          ),
        )
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      const result: NovaVerseLeagueEntryRecord = {
        userId: row.userId,
        weekKey: row.weekKey,
        cohortKey: row.cohortKey,
        tier: row.tier,
        joinedAt: row.joinedAt,
      };
      return result;
    },

    async listLeagueCohorts(weekKeyValue, prefix) {
      const db = await getPgDb();
      const rows = await db
        .select({
          cohortKey: schema.novaverseLeagueEntries.cohortKey,
          size: sql<number>`count(*)::int`,
        })
        .from(schema.novaverseLeagueEntries)
        .where(
          and(
            eq(schema.novaverseLeagueEntries.weekKey, weekKeyValue),
            sql`${schema.novaverseLeagueEntries.cohortKey} like ${`${prefix}%`}`,
          ),
        )
        .groupBy(schema.novaverseLeagueEntries.cohortKey)
        .orderBy(schema.novaverseLeagueEntries.cohortKey);
      return rows.map((row) => ({ cohortKey: row.cohortKey, size: Number(row.size) }));
    },

    async joinLeague({ userId, weekKey: weekKeyValue, cohortKey, tier }) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseLeagueEntries)
        .values({ userId, weekKey: weekKeyValue, cohortKey, tier })
        .onConflictDoNothing({
          target: [schema.novaverseLeagueEntries.userId, schema.novaverseLeagueEntries.weekKey],
        })
        .returning();
      if (inserted[0]) {
        const row = inserted[0];
        const result: NovaVerseLeagueEntryRecord = {
          userId: row.userId,
          weekKey: row.weekKey,
          cohortKey: row.cohortKey,
          tier: row.tier,
          joinedAt: row.joinedAt,
        };
        return result;
      }
      const existing = await db
        .select()
        .from(schema.novaverseLeagueEntries)
        .where(
          and(
            eq(schema.novaverseLeagueEntries.userId, userId),
            eq(schema.novaverseLeagueEntries.weekKey, weekKeyValue),
          ),
        )
        .limit(1);
      const row = existing[0];
      const result: NovaVerseLeagueEntryRecord = {
        userId: row.userId,
        weekKey: row.weekKey,
        cohortKey: row.cohortKey,
        tier: row.tier,
        joinedAt: row.joinedAt,
      };
      return result;
    },

    async listLeagueStandings(cohortKey, start, end) {
      const db = await getPgDb();
      const rows = await db
        .select({
          userId: schema.novaverseLeagueEntries.userId,
          name: schema.users.name,
          shareProfile: schema.novaverseProfiles.shareProfile,
          joinedAt: schema.novaverseLeagueEntries.joinedAt,
          xpTotal: schema.novaverseProfiles.xpTotal,
          weeklyXp: sql<number>`coalesce((
            select sum(${schema.novaverseXpEvents.xp})::int
            from ${schema.novaverseXpEvents}
            where ${schema.novaverseXpEvents.userId} = ${schema.novaverseLeagueEntries.userId}
              and ${schema.novaverseXpEvents.createdAt} >= ${start}
              and ${schema.novaverseXpEvents.createdAt} < ${end}
          ), 0)`,
        })
        .from(schema.novaverseLeagueEntries)
        .innerJoin(schema.users, eq(schema.users.id, schema.novaverseLeagueEntries.userId))
        .leftJoin(
          schema.novaverseProfiles,
          eq(schema.novaverseProfiles.userId, schema.novaverseLeagueEntries.userId),
        )
        .where(eq(schema.novaverseLeagueEntries.cohortKey, cohortKey))
        .orderBy(desc(schema.novaverseLeagueEntries.joinedAt));
      const result: NovaVerseStandingRow[] = rows
        .map((row) => ({
          userId: row.userId,
          name: row.name,
          weeklyXp: Number(row.weeklyXp),
          xpTotal: Number(row.xpTotal ?? 0),
          shareProfile: Boolean(row.shareProfile),
          joinedAt: row.joinedAt,
        }))
        .sort((a, b) => b.weeklyXp - a.weeklyXp || a.joinedAt.getTime() - b.joinedAt.getTime() || a.userId - b.userId);
      return result;
    },

    async listPublicLeaderboard(start, end, limit) {
      const db = await getPgDb();
      const rows = await db
        .select({
          userId: schema.novaverseProfiles.userId,
          name: schema.users.name,
          shareProfile: schema.novaverseProfiles.shareProfile,
          joinedAt: schema.novaverseProfiles.createdAt,
          xpTotal: schema.novaverseProfiles.xpTotal,
          weeklyXp: sql<number>`coalesce((
            select sum(${schema.novaverseXpEvents.xp})::int
            from ${schema.novaverseXpEvents}
            where ${schema.novaverseXpEvents.userId} = ${schema.novaverseProfiles.userId}
              and ${schema.novaverseXpEvents.createdAt} >= ${start}
              and ${schema.novaverseXpEvents.createdAt} < ${end}
          ), 0)`,
        })
        .from(schema.novaverseProfiles)
        .innerJoin(schema.users, eq(schema.users.id, schema.novaverseProfiles.userId))
        .where(eq(schema.novaverseProfiles.shareProfile, true))
        .limit(200);
      const result: NovaVerseStandingRow[] = rows
        .map((row) => ({
          userId: row.userId,
          name: row.name,
          weeklyXp: Number(row.weeklyXp),
          xpTotal: row.xpTotal,
          shareProfile: row.shareProfile,
          joinedAt: row.joinedAt,
        }))
        .filter((row) => row.weeklyXp > 0)
        .sort((a, b) => b.weeklyXp - a.weeklyXp || b.xpTotal - a.xpTotal || a.userId - b.userId)
        .slice(0, Math.max(1, Math.min(50, limit)));
      return result;
    },

    async findSquadByCode(code) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.novaverseSquads).where(eq(schema.novaverseSquads.code, code)).limit(1);
      return rows[0] ? toSquad(rows[0]) : null;
    },

    async getSquadForUser(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ squad: schema.novaverseSquads })
        .from(schema.novaverseSquadMembers)
        .innerJoin(schema.novaverseSquads, eq(schema.novaverseSquads.id, schema.novaverseSquadMembers.squadId))
        .where(eq(schema.novaverseSquadMembers.userId, userId))
        .limit(1);
      return rows[0] ? toSquad(rows[0].squad) : null;
    },

    async listSquadMembers(squadId, start, end) {
      const db = await getPgDb();
      const rows = await db
        .select({
          userId: schema.novaverseSquadMembers.userId,
          name: schema.users.name,
          role: schema.novaverseSquadMembers.role,
          joinedAt: schema.novaverseSquadMembers.joinedAt,
          weeklyXp: sql<number>`coalesce((
            select sum(${schema.novaverseXpEvents.xp})::int
            from ${schema.novaverseXpEvents}
            where ${schema.novaverseXpEvents.userId} = ${schema.novaverseSquadMembers.userId}
              and ${schema.novaverseXpEvents.createdAt} >= ${start}
              and ${schema.novaverseXpEvents.createdAt} < ${end}
          ), 0)`,
        })
        .from(schema.novaverseSquadMembers)
        .innerJoin(schema.users, eq(schema.users.id, schema.novaverseSquadMembers.userId))
        .where(eq(schema.novaverseSquadMembers.squadId, squadId))
        .orderBy(desc(schema.novaverseSquadMembers.joinedAt));
      const result: NovaVerseSquadMemberRow[] = rows.map((row) => ({
        userId: row.userId,
        name: row.name,
        role: row.role,
        joinedAt: row.joinedAt,
        weeklyXp: Number(row.weeklyXp),
      }));
      return result;
    },

    async createSquad({ ownerId, name, code }) {
      const db = await getPgDb();
      const membership = await db
        .select({ id: schema.novaverseSquadMembers.id })
        .from(schema.novaverseSquadMembers)
        .where(eq(schema.novaverseSquadMembers.userId, ownerId))
        .limit(1);
      if (membership.length > 0) return { ok: false, reason: "already_member" };
      const existing = await db
        .select({ id: schema.novaverseSquads.id })
        .from(schema.novaverseSquads)
        .where(eq(schema.novaverseSquads.code, code))
        .limit(1);
      if (existing.length > 0) return { ok: false, reason: "code_taken" };
      const inserted = await db
        .insert(schema.novaverseSquads)
        .values({ ownerId, name, code })
        .returning({ id: schema.novaverseSquads.id });
      const squadId = inserted[0].id;
      await db.insert(schema.novaverseSquadMembers).values({ squadId, userId: ownerId, role: "owner" });
      const result: NovaVerseJoinSquadResult = { ok: true, squadId };
      return result;
    },

    async joinSquad({ squadId, userId, maxSize }) {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const existing = await tx
          .select({ id: schema.novaverseSquadMembers.id })
          .from(schema.novaverseSquadMembers)
          .where(eq(schema.novaverseSquadMembers.userId, userId))
          .limit(1);
        if (existing.length > 0) return { ok: false, reason: "already_member" } as const;
        const sized = await tx
          .select({ value: sql<number>`count(*)::int` })
          .from(schema.novaverseSquadMembers)
          .where(eq(schema.novaverseSquadMembers.squadId, squadId));
        if (Number(sized[0]?.value ?? 0) >= maxSize) return { ok: false, reason: "full" } as const;
        await tx.insert(schema.novaverseSquadMembers).values({ squadId, userId, role: "member" });
        return { ok: true, squadId } as const;
      });
    },

    async leaveSquad(userId) {
      const db = await getPgDb();
      const rows = await db
        .delete(schema.novaverseSquadMembers)
        .where(eq(schema.novaverseSquadMembers.userId, userId))
        .returning({ id: schema.novaverseSquadMembers.id });
      return rows.length > 0;
    },

    async deleteSquad(squadId) {
      const db = await getPgDb();
      await db.delete(schema.novaverseSquads).where(eq(schema.novaverseSquads.id, squadId));
    },

    async countSquadMembers(squadId) {
      const db = await getPgDb();
      const rows = await db
        .select({ value: sql<number>`count(*)::int` })
        .from(schema.novaverseSquadMembers)
        .where(eq(schema.novaverseSquadMembers.squadId, squadId));
      return Number(rows[0]?.value ?? 0);
    },

    async createFriendRequest(requesterId, addresseeId) {
      const db = await getPgDb();
      const blocked = await db
        .select({ id: schema.novaverseBlocks.id })
        .from(schema.novaverseBlocks)
        .where(
          or(
            and(
              eq(schema.novaverseBlocks.userId, requesterId),
              eq(schema.novaverseBlocks.blockedUserId, addresseeId),
            ),
            and(
              eq(schema.novaverseBlocks.userId, addresseeId),
              eq(schema.novaverseBlocks.blockedUserId, requesterId),
            ),
          ),
        )
        .limit(1);
      if (blocked.length > 0) return "blocked";

      const existing = await db
        .select()
        .from(schema.novaverseFriendships)
        .where(
          or(
            and(
              eq(schema.novaverseFriendships.requesterId, requesterId),
              eq(schema.novaverseFriendships.addresseeId, addresseeId),
            ),
            and(
              eq(schema.novaverseFriendships.requesterId, addresseeId),
              eq(schema.novaverseFriendships.addresseeId, requesterId),
            ),
          ),
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].status === "accepted") return "accepted";
        return "existing";
      }
      await db.insert(schema.novaverseFriendships).values({ requesterId, addresseeId });
      return "created";
    },

    async respondFriendRequest(addresseeId, requesterId, accept) {
      const db = await getPgDb();
      const rows = await db
        .update(schema.novaverseFriendships)
        .set({ status: accept ? "accepted" : "declined", updatedAt: new Date() })
        .where(
          and(
            eq(schema.novaverseFriendships.requesterId, requesterId),
            eq(schema.novaverseFriendships.addresseeId, addresseeId),
            eq(schema.novaverseFriendships.status, "pending"),
          ),
        )
        .returning({ id: schema.novaverseFriendships.id });
      return rows.length > 0;
    },

    async listFriends(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({
          requesterId: schema.novaverseFriendships.requesterId,
          addresseeId: schema.novaverseFriendships.addresseeId,
          updatedAt: schema.novaverseFriendships.updatedAt,
        })
        .from(schema.novaverseFriendships)
        .where(
          and(
            eq(schema.novaverseFriendships.status, "accepted"),
            or(
              eq(schema.novaverseFriendships.requesterId, userId),
              eq(schema.novaverseFriendships.addresseeId, userId),
            ),
          ),
        );
      const otherIds = rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId));
      if (otherIds.length === 0) return [];
      const users = await db
        .select({ id: schema.users.id, name: schema.users.name })
        .from(schema.users)
        .where(inArray(schema.users.id, otherIds));
      const nameById = new Map(users.map((user) => [user.id, user.name]));
      const sinceById = new Map(
        rows.map((row) => [row.requesterId === userId ? row.addresseeId : row.requesterId, row.updatedAt]),
      );
      const result: NovaVerseFriendRow[] = otherIds.map((id) => ({
        userId: id,
        name: nameById.get(id) ?? "یادگیرنده",
        since: sinceById.get(id) ?? new Date(),
      }));
      return result;
    },

    async listIncomingFriendRequests(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({
          requesterId: schema.novaverseFriendships.requesterId,
          createdAt: schema.novaverseFriendships.createdAt,
          name: schema.users.name,
        })
        .from(schema.novaverseFriendships)
        .innerJoin(schema.users, eq(schema.users.id, schema.novaverseFriendships.requesterId))
        .where(
          and(
            eq(schema.novaverseFriendships.addresseeId, userId),
            eq(schema.novaverseFriendships.status, "pending"),
          ),
        )
        .orderBy(desc(schema.novaverseFriendships.createdAt));
      const result: NovaVerseFriendRequestRow[] = rows.map((row) => ({
        requesterId: row.requesterId,
        name: row.name,
        createdAt: row.createdAt,
      }));
      return result;
    },

    async areFriends(first, second) {
      const db = await getPgDb();
      const rows = await db
        .select({ id: schema.novaverseFriendships.id })
        .from(schema.novaverseFriendships)
        .where(
          and(
            eq(schema.novaverseFriendships.status, "accepted"),
            or(
              and(
                eq(schema.novaverseFriendships.requesterId, first),
                eq(schema.novaverseFriendships.addresseeId, second),
              ),
              and(
                eq(schema.novaverseFriendships.requesterId, second),
                eq(schema.novaverseFriendships.addresseeId, first),
              ),
            ),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async removeFriend(first, second) {
      const db = await getPgDb();
      await db
        .delete(schema.novaverseFriendships)
        .where(
          or(
            and(
              eq(schema.novaverseFriendships.requesterId, first),
              eq(schema.novaverseFriendships.addresseeId, second),
            ),
            and(
              eq(schema.novaverseFriendships.requesterId, second),
              eq(schema.novaverseFriendships.addresseeId, first),
            ),
          ),
        );
    },

    async blockUser(userId, blockedUserId) {
      const db = await getPgDb();
      await db
        .insert(schema.novaverseBlocks)
        .values({ userId, blockedUserId })
        .onConflictDoNothing({
          target: [schema.novaverseBlocks.userId, schema.novaverseBlocks.blockedUserId],
        });
      // Blocking also removes any friendship/request between the two.
      await db
        .delete(schema.novaverseFriendships)
        .where(
          or(
            and(
              eq(schema.novaverseFriendships.requesterId, userId),
              eq(schema.novaverseFriendships.addresseeId, blockedUserId),
            ),
            and(
              eq(schema.novaverseFriendships.requesterId, blockedUserId),
              eq(schema.novaverseFriendships.addresseeId, userId),
            ),
          ),
        );
    },

    async unblockUser(userId, blockedUserId) {
      const db = await getPgDb();
      await db
        .delete(schema.novaverseBlocks)
        .where(
          and(
            eq(schema.novaverseBlocks.userId, userId),
            eq(schema.novaverseBlocks.blockedUserId, blockedUserId),
          ),
        );
    },

    async listBlocked(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ userId: schema.novaverseBlocks.blockedUserId, name: schema.users.name })
        .from(schema.novaverseBlocks)
        .innerJoin(schema.users, eq(schema.users.id, schema.novaverseBlocks.blockedUserId))
        .where(eq(schema.novaverseBlocks.userId, userId));
      return rows.map((row) => ({ userId: row.userId, name: row.name }));
    },

    async isBlocked(first, second) {
      const db = await getPgDb();
      const rows = await db
        .select({ id: schema.novaverseBlocks.id })
        .from(schema.novaverseBlocks)
        .where(
          or(
            and(
              eq(schema.novaverseBlocks.userId, first),
              eq(schema.novaverseBlocks.blockedUserId, second),
            ),
            and(
              eq(schema.novaverseBlocks.userId, second),
              eq(schema.novaverseBlocks.blockedUserId, first),
            ),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async findUserByIdentifier(identifier) {
      const db = await getPgDb();
      const normalized = identifier.trim().toLowerCase();
      if (!normalized) return null;
      const rows = await db
        .select({ id: schema.users.id, name: schema.users.name })
        .from(schema.users)
        .where(
          or(
            eq(sql`lower(${schema.users.email})`, normalized),
            eq(sql`lower(${schema.users.username})`, normalized),
          ),
        )
        .limit(2);
      // Ambiguous (email/username collisions) is treated as "not found".
      return rows.length === 1 ? rows[0] : null;
    },

    async createDuel({ challengerId, opponentId, exerciseSlug, deadline }) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseDuels)
        .values({ challengerId, opponentId, exerciseSlug, deadline, status: "active" })
        .returning();
      return toDuel(inserted[0]);
    },

    async getDuel(id) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.novaverseDuels).where(eq(schema.novaverseDuels.id, id)).limit(1);
      return rows[0] ? toDuel(rows[0]) : null;
    },

    async listDuels(userId, limit = 20) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseDuels)
        .where(
          or(
            eq(schema.novaverseDuels.challengerId, userId),
            eq(schema.novaverseDuels.opponentId, userId),
          ),
        )
        .orderBy(desc(schema.novaverseDuels.createdAt))
        .limit(Math.max(1, Math.min(50, limit)));
      return rows.map(toDuel);
    },

    async updateDuel(id, patch) {
      const db = await getPgDb();
      const values: Partial<typeof schema.novaverseDuels.$inferInsert> = { updatedAt: new Date() };
      if (patch.status !== undefined) values.status = patch.status;
      if (patch.challengerPassedAt !== undefined) values.challengerPassedAt = patch.challengerPassedAt;
      if (patch.opponentPassedAt !== undefined) values.opponentPassedAt = patch.opponentPassedAt;
      if (patch.winnerId !== undefined) values.winnerId = patch.winnerId;
      await db.update(schema.novaverseDuels).set(values).where(eq(schema.novaverseDuels.id, id));
    },

    async countOpenDuels(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ value: count() })
        .from(schema.novaverseDuels)
        .where(
          and(
            eq(schema.novaverseDuels.status, "active"),
            or(
              eq(schema.novaverseDuels.challengerId, userId),
              eq(schema.novaverseDuels.opponentId, userId),
            ),
          ),
        );
      return Number(rows[0]?.value ?? 0);
    },

    async listBossSteps(userId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.novaverseBossSteps)
        .where(eq(schema.novaverseBossSteps.userId, userId));
      const result: NovaVerseBossStepRecord[] = rows.map((row) => ({
        bossKey: row.bossKey,
        stepKey: row.stepKey,
        createdAt: row.createdAt,
      }));
      return result;
    },

    async recordBossStep(userId, bossKey, stepKey) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.novaverseBossSteps)
        .values({ userId, bossKey, stepKey })
        .onConflictDoNothing({
          target: [
            schema.novaverseBossSteps.userId,
            schema.novaverseBossSteps.bossKey,
            schema.novaverseBossSteps.stepKey,
          ],
        })
        .returning({ id: schema.novaverseBossSteps.id });
      return inserted.length > 0;
    },

    async createReport({ reporterId, targetUserId, reason, details }) {
      const db = await getPgDb();
      await db.insert(schema.novaverseReports).values({
        reporterId,
        targetUserId,
        reason,
        details: details.slice(0, 1_000),
      });
      // Keep an audit trail for staff review without exposing reporter identity
      // in any NovaVerse surface.
      await db.insert(schema.auditLogs).values({
        userId: reporterId,
        action: "novaverse.report",
        meta: JSON.stringify({ targetUserId, reason }),
      });
    },
  };
}
