// PostgreSQL implementation of the Phase 4 learning-intelligence repository.
//
// Write rules match the other PostgreSQL repositories: single transaction per
// mutation, reads scoped to the owning user (this module has no staff/admin
// surface at all — learning profiles are private).
import { and, count, eq, sql } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import type {
  LearningLevel,
  LearningProfileInput,
  LearningProfileRecord,
  LearningRepository,
  NotificationPreferenceRecord,
  OnboardingState,
  PushSubscriptionRecord,
} from "./types";

const MAX_JSON_ARRAY = 100;

function parseStringArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string").slice(0, MAX_JSON_ARRAY);
  } catch {
    return [];
  }
}

function toProfile(row: schema.LearningProfileRow): LearningProfileRecord {
  return {
    userId: row.userId,
    selfLevel: row.selfLevel,
    placementLevel: (row.placementLevel as LearningLevel | null) ?? null,
    confirmedLevel: row.confirmedLevel as LearningLevel,
    goals: parseStringArray(row.goals),
    interests: parseStringArray(row.interests),
    weeklyMinutes: row.weeklyMinutes,
    activePath: row.activePath,
    skippedCourseSlugs: parseStringArray(row.skippedCourseSlugs),
    onboardingState: row.onboardingState as OnboardingState,
    onboardingCompletedAt: row.onboardingCompletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toPref(row: schema.NotificationPreferenceRow): NotificationPreferenceRecord {
  return { category: row.category, inAppEnabled: row.inAppEnabled, pushEnabled: row.pushEnabled };
}

export function createPgLearningRepository(): LearningRepository {
  return {
    async getLearningProfile(userId) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.learningProfiles).where(eq(schema.learningProfiles.userId, userId)).limit(1);
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async upsertLearningProfile(userId, input: LearningProfileInput) {
      const db = await getPgDb();
      const values = {
        userId,
        selfLevel: input.selfLevel,
        placementLevel: input.placementLevel,
        confirmedLevel: input.confirmedLevel,
        goals: JSON.stringify(input.goals.slice(0, MAX_JSON_ARRAY)),
        interests: JSON.stringify(input.interests.slice(0, MAX_JSON_ARRAY)),
        weeklyMinutes: input.weeklyMinutes,
        activePath: input.activePath,
        onboardingState: "completed" as const,
        onboardingCompletedAt: new Date(),
        updatedAt: new Date(),
      };
      const rows = await db
        .insert(schema.learningProfiles)
        .values(values)
        .onConflictDoUpdate({
          target: schema.learningProfiles.userId,
          set: {
            selfLevel: values.selfLevel,
            placementLevel: values.placementLevel,
            confirmedLevel: values.confirmedLevel,
            goals: values.goals,
            interests: values.interests,
            weeklyMinutes: values.weeklyMinutes,
            activePath: values.activePath,
            onboardingState: values.onboardingState,
            onboardingCompletedAt: values.onboardingCompletedAt,
            updatedAt: values.updatedAt,
            // skippedCourseSlugs deliberately NOT overwritten here
          },
        })
        .returning();
      return toProfile(rows[0]);
    },

    async setSkippedCourses(userId, slugs) {
      const db = await getPgDb();
      const clean = Array.from(new Set(slugs.filter((slug) => typeof slug === "string" && /^[a-z0-9][a-z0-9-]{0,127}$/.test(slug)))).slice(0, MAX_JSON_ARRAY);
      // Insert-if-missing so skipping works before onboarding is completed, then update the set wholesale.
      await db
        .insert(schema.learningProfiles)
        .values({ userId, skippedCourseSlugs: JSON.stringify(clean), updatedAt: new Date() })
        .onConflictDoUpdate({ target: schema.learningProfiles.userId, set: { skippedCourseSlugs: JSON.stringify(clean), updatedAt: new Date() } });
      return clean;
    },

    async setActivePath(userId, activePath) {
      const db = await getPgDb();
      await db
        .insert(schema.learningProfiles)
        .values({ userId, activePath, updatedAt: new Date() })
        .onConflictDoUpdate({ target: schema.learningProfiles.userId, set: { activePath, updatedAt: new Date() } });
    },

    async skipOnboarding(userId) {
      const db = await getPgDb();
      await db
        .insert(schema.learningProfiles)
        .values({ userId, onboardingState: "skipped", updatedAt: new Date() })
        .onConflictDoUpdate({ target: schema.learningProfiles.userId, set: { onboardingState: "skipped", updatedAt: new Date() } });
    },

    async deleteLearningProfile(userId) {
      const db = await getPgDb();
      const result = await db.delete(schema.learningProfiles).where(eq(schema.learningProfiles.userId, userId));
      return ((result as unknown as { rowCount?: number }).rowCount ?? 0) > 0;
    },

    async getCompletedLessonsByCourse(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ courseSlug: schema.lessonProgress.courseSlug, completed: count() })
        .from(schema.lessonProgress)
        .where(and(eq(schema.lessonProgress.userId, userId), eq(schema.lessonProgress.status, "completed")))
        .groupBy(schema.lessonProgress.courseSlug);
      return rows.map((row) => ({ courseSlug: row.courseSlug, completed: row.completed }));
    },

    async listNotificationPreferences(userId) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.notificationPreferences).where(eq(schema.notificationPreferences.userId, userId));
      return rows.map(toPref);
    },

    async setNotificationPreference(userId, category, patch) {
      const db = await getPgDb();
      if (category === "security") {
        // Security notices can never be disabled; refuse rather than store a dead row.
        throw new Error("notification_preferences.security is not storable");
      }
      const rows = await db
        .insert(schema.notificationPreferences)
        .values({
          userId,
          category,
          inAppEnabled: patch.inAppEnabled ?? true,
          pushEnabled: patch.pushEnabled ?? false,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.notificationPreferences.userId, schema.notificationPreferences.category],
          set: {
            ...(patch.inAppEnabled !== undefined ? { inAppEnabled: patch.inAppEnabled } : {}),
            ...(patch.pushEnabled !== undefined ? { pushEnabled: patch.pushEnabled } : {}),
            updatedAt: new Date(),
          },
        })
        .returning();
      return toPref(rows[0]);
    },

    async upsertPushSubscription(input) {
      const db = await getPgDb();
      await db
        .insert(schema.pushSubscriptions)
        .values({
          userId: input.userId,
          endpoint: input.endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          userAgent: input.userAgent ?? null,
        })
        .onConflictDoUpdate({
          target: schema.pushSubscriptions.endpoint,
          set: { userId: input.userId, p256dh: input.p256dh, auth: input.auth, userAgent: input.userAgent ?? null },
        });
    },

    async removePushSubscription(userId, endpoint) {
      const db = await getPgDb();
      const result = await db
        .delete(schema.pushSubscriptions)
        .where(and(eq(schema.pushSubscriptions.userId, userId), eq(schema.pushSubscriptions.endpoint, endpoint)));
      return ((result as unknown as { rowCount?: number }).rowCount ?? 0) > 0;
    },

    async listPushSubscriptions(userId): Promise<PushSubscriptionRecord[]> {
      const db = await getPgDb();
      const rows = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
      return rows.map((row) => ({ endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth, userAgent: row.userAgent, createdAt: row.createdAt }));
    },
  };
}
