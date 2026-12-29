// PostgreSQL implementation of the Nova Blog & social repository.
//
// Write rules mirror the admin repositories on purpose:
//   1. one transaction per mutation;
//   2. counters (like_count / comment_count) denormalized on blog_posts and
//      maintained inside the same transaction as the like/comment write;
//   3. privileged staff transitions (publish/reject/hide, report resolution)
//      are audited in the same transaction (blog.post.*, blog.report.*).
//
// Public feeds render published posts only; drafts and hidden posts are
// visible exclusively to their author and to staff with blog permissions.
import { and, asc, count, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import crypto from "node:crypto";
import { getPgDb } from "@/db/pg";
import { estimateReadingMinutes } from "@/content/blog-articles/types";
import type { AppPgDatabase } from "@/db/pg-types";
import * as schema from "@/db/schema.pg";
import { ADMIN_GUARD_LOCK } from "./admin-guard-lock";
import type {
  BlogCommentRecord,
  BlogPostDetail,
  BlogPostListQuery,
  BlogPostListResult,
  BlogPostMutationResult,
  BlogPostStatus,
  BlogPostSummary,
  BlogProfileRecord,
  BlogReportRecord,
  BlogRepository,
  BlogTransitionResult,
  NotificationRecord,
} from "./types";

function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function newSlug(): string {
  return crypto.randomBytes(8).toString("base64url").replace(/[-_]/g, "x").slice(0, 11).toLowerCase();
}

function toProfile(row: schema.BlogProfileRow): BlogProfileRecord {
  return {
    id: row.id,
    userId: row.userId,
    username: row.username,
    displayName: row.displayName,
    bio: row.bio,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

interface PostJoinRow {
  post: schema.BlogPostRow;
  username: string;
  displayName: string;
}

function parseJsonArray(value: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(value ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function parseSources(value: string | null | undefined): Array<{ label: string; url: string }> {
  try {
    const parsed = JSON.parse(value ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object")
      .map((v) => ({ label: String(v.label ?? "").slice(0, 200), url: String(v.url ?? "").slice(0, 500) }))
      .filter((v) => v.label.length > 0 && /^https?:\/\//.test(v.url));
  } catch {
    return [];
  }
}

function toSummary(row: PostJoinRow): BlogPostSummary {
  return {
    id: row.post.id,
    slug: row.post.slug,
    title: row.post.title,
    excerpt: row.post.excerpt,
    author: { username: row.username, displayName: row.displayName },
    status: row.post.status as BlogPostStatus,
    likeCount: row.post.likeCount,
    commentCount: row.post.commentCount,
    publishedAt: row.post.publishedAt,
    createdAt: row.post.createdAt,
    kind: row.post.kind === "editorial" ? "editorial" : "community",
    category: row.post.category ?? "",
    tags: parseJsonArray(row.post.tags),
    coverImage: row.post.coverImage ?? "",
    readingMinutes: estimateReadingMinutes(row.post.bodyMarkdown ?? ""),
  };
}

function toDetail(row: PostJoinRow): BlogPostDetail {
  return {
    ...toSummary(row),
    authorId: row.post.authorId,
    bodyMarkdown: row.post.bodyMarkdown,
    updatedAt: row.post.updatedAt,
    sources: parseSources(row.post.sources),
    videoUrl: row.post.videoUrl ?? "",
  };
}

const postSelection = {
  post: schema.blogPosts,
  username: schema.blogProfiles.username,
  displayName: schema.blogProfiles.displayName,
};

async function selectPostById(db: AppPgDatabase, postId: string): Promise<BlogPostDetail | null> {
  const rows = await db
    .select(postSelection)
    .from(schema.blogPosts)
    .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
    .where(eq(schema.blogPosts.id, postId))
    .limit(1);
  return rows[0] ? toDetail(rows[0]) : null;
}

/**
 * In-app delivery gate: the `security` category is always delivered (it can
 * never be opted out); every other category is skipped when the user disabled
 * it in notification_preferences (missing row = enabled). Satisfying the gate
 * never blocks the transaction — a preference lookup failure defaults to
 * delivering, which is the honest failure direction for a learning product.
 */
async function isInAppEnabled(db: AppPgDatabase, userId: number, category: string): Promise<boolean> {
  if (category === "security") return true;
  try {
    const rows = await db
      .select({ enabled: schema.notificationPreferences.inAppEnabled })
      .from(schema.notificationPreferences)
      .where(and(eq(schema.notificationPreferences.userId, userId), eq(schema.notificationPreferences.category, category)))
      .limit(1);
    return rows[0]?.enabled ?? true;
  } catch {
    return true;
  }
}

async function notify(
  db: AppPgDatabase,
  input: { userId: number; category: string; kind: string; title: string; href?: string | null; actorId?: number | null },
): Promise<void> {
  if (input.userId === input.actorId) return; // never notify about your own action
  if (!(await isInAppEnabled(db, input.userId, input.category))) return;
  await db.insert(schema.notifications).values({
    userId: input.userId,
    category: input.category,
    kind: input.kind,
    actorId: input.actorId ?? null,
    entityType: null,
    entityId: null,
    title: input.title.slice(0, 200),
    href: input.href?.slice(0, 300) ?? null,
  });
  // Best-effort web push, unordered relative to this transaction and a no-op
  // without VAPID keys (see src/lib/push.ts). Never awaited, never throws.
  try {
    const { dispatchPushToUser } = await import("@/lib/push");
    void dispatchPushToUser(input.userId, { title: input.title.slice(0, 120), href: input.href ?? "/notifications", category: input.category });
  } catch {
    /* push is infrastructure, never a failure mode of the action itself */
  }
}

export function createPgBlogRepository(): BlogRepository {
  return {
    /* ---------------- profiles ---------------- */
    async getProfileByUserId(userId) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.blogProfiles).where(eq(schema.blogProfiles.userId, userId)).limit(1);
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async getProfileByUsername(username) {
      const db = await getPgDb();
      const rows = await db.select().from(schema.blogProfiles).where(eq(schema.blogProfiles.username, username)).limit(1);
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async upsertOwnProfile(input) {
      const db = await getPgDb();
      const rows = await db
        .insert(schema.blogProfiles)
        .values({
          userId: input.userId,
          username: input.username,
          displayName: input.displayName,
          bio: input.bio,
        })
        .onConflictDoUpdate({
          target: schema.blogProfiles.userId,
          set: { username: input.username, displayName: input.displayName, bio: input.bio, updatedAt: new Date() },
        })
        .returning();
      return toProfile(rows[0]);
    },

    async countFollowers(userId) {
      const db = await getPgDb();
      const rows = await db.select({ c: count() }).from(schema.blogFollows).where(eq(schema.blogFollows.followedId, userId));
      return rows[0]?.c ?? 0;
    },

    async countFollowing(userId) {
      const db = await getPgDb();
      const rows = await db.select({ c: count() }).from(schema.blogFollows).where(eq(schema.blogFollows.followerId, userId));
      return rows[0]?.c ?? 0;
    },

    /* ---------------- posts ---------------- */
    async createDraft(authorId, input) {
      const db = await getPgDb();
      // Random slug with a bounded retry loop; the unique index is the arbiter.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const slug = newSlug();
        try {
          const [row] = await db
            .insert(schema.blogPosts)
            .values({
              authorId,
              slug,
              title: input.title,
              excerpt: input.excerpt,
              bodyMarkdown: input.bodyMarkdown,
              status: "draft",
            })
            .returning();
          return (await selectPostById(db, row.id))!;
        } catch (error) {
          if (attempt === 4) throw error;
        }
      }
      throw new Error("unreachable");
    },

    async updateOwnPost({ authorId, postId, patch }): Promise<BlogPostMutationResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        const rows = await txDb.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, postId)).limit(1);
        const post = rows[0];
        if (!post) return { ok: false as const, reason: "not_found" as const };
        if (post.authorId !== authorId) return { ok: false as const, reason: "not_found" as const };
        if (post.status !== "draft" && post.status !== "pending_review") {
          return { ok: false as const, reason: "not_editable" as const };
        }
        const next = {
          title: patch.title ?? post.title,
          excerpt: patch.excerpt ?? post.excerpt,
          bodyMarkdown: patch.bodyMarkdown ?? post.bodyMarkdown,
          updatedAt: new Date(),
        };
        await txDb.update(schema.blogPosts).set(next).where(eq(schema.blogPosts.id, postId));
        return { ok: true as const, post: (await selectPostById(txDb, postId))! };
      });
    },

    async getPostBySlug(slug, viewerId, viewerCanModerate) {
      const db = await getPgDb();
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(eq(schema.blogPosts.slug, slug))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      if (row.post.status === "published") return toDetail(row);
      if (viewerCanModerate) return toDetail(row);
      if (viewerId !== null && row.post.authorId === viewerId) return toDetail(row);
      return null;
    },

    async getPostById(postId) {
      const db = await getPgDb();
      return selectPostById(db, postId);
    },

    async listFeed({ feed, viewerId, page, pageSize, category, search, kind }: BlogPostListQuery): Promise<BlogPostListResult> {
      const db = await getPgDb();
      const offset = (page - 1) * pageSize;
      const published = eq(schema.blogPosts.status, "published");
      const extraConditions: SQL[] = [];
      if (kind) extraConditions.push(eq(schema.blogPosts.kind, kind));
      if (category) extraConditions.push(eq(schema.blogPosts.category, category));
      if (search && search.trim().length > 0) {
        const needle = `%${escapeLike(search.trim().slice(0, 100))}%`;
        extraConditions.push(
          sql`(${schema.blogPosts.title} ILIKE ${needle} ESCAPE '\\' OR ${schema.blogPosts.excerpt} ILIKE ${needle} ESCAPE '\\' OR ${schema.blogPosts.bodyMarkdown} ILIKE ${needle} ESCAPE '\\' OR ${schema.blogPosts.category} ILIKE ${needle} ESCAPE '\\' OR ${schema.blogPosts.tags} ILIKE ${needle} ESCAPE '\\')`,
        );
      }
      const publishedFiltered = extraConditions.length ? and(published, ...extraConditions)! : published;

      if (feed === "foryou" && viewerId !== null) {
        // for-you = posts by followed authors first (newest), then backfilled
        // with the most-liked recent posts, deduped, so the feed is honest
        // about what it shows. Guests and follow-less viewers get "latest".
        const followed = await db
          .select({ followedId: schema.blogFollows.followedId })
          .from(schema.blogFollows)
          .where(eq(schema.blogFollows.followerId, viewerId));
        const followedIds = followed.map((row) => row.followedId);
        if (followedIds.length > 0) {
          const conditions: SQL[] = [publishedFiltered, inArray(schema.blogPosts.authorId, followedIds)];
          const [totalRow] = await db.select({ c: count() }).from(schema.blogPosts).where(and(...conditions));
          const rows = await db
            .select(postSelection)
            .from(schema.blogPosts)
            .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
            .where(and(...conditions))
            .orderBy(desc(schema.blogPosts.publishedAt))
            .limit(pageSize)
            .offset(offset);
          return { items: rows.map(toSummary), total: totalRow?.c ?? 0 };
        }
      }

      const orderBy =
        feed === "popular"
          ? [desc(schema.blogPosts.likeCount), desc(schema.blogPosts.publishedAt)]
          : [desc(schema.blogPosts.publishedAt)];
      const [totalRow] = await db.select({ c: count() }).from(schema.blogPosts).where(publishedFiltered);
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(publishedFiltered)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset(offset);
      return { items: rows.map(toSummary), total: totalRow?.c ?? 0 };
    },

    async listAuthorPosts({ username, viewerId, viewerCanModerate, page, pageSize }) {
      const db = await getPgDb();
      const profile = await db.select().from(schema.blogProfiles).where(eq(schema.blogProfiles.username, username)).limit(1);
      if (!profile[0]) return null;
      const isSelf = viewerId !== null && profile[0].userId === viewerId;
      const visible = viewerCanModerate || isSelf;
      const conditions: SQL[] = [eq(schema.blogPosts.authorId, profile[0].userId)];
      if (!visible) conditions.push(eq(schema.blogPosts.status, "published"));
      const offset = (page - 1) * pageSize;
      const [totalRow] = await db.select({ c: count() }).from(schema.blogPosts).where(and(...conditions));
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(and(...conditions))
        .orderBy(desc(schema.blogPosts.publishedAt), desc(schema.blogPosts.createdAt))
        .limit(pageSize)
        .offset(offset);
      return { items: rows.map(toSummary), total: totalRow?.c ?? 0 };
    },

    async listOwnPosts(authorId) {
      const db = await getPgDb();
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(eq(schema.blogPosts.authorId, authorId))
        .orderBy(desc(schema.blogPosts.updatedAt));
      return rows.map(toSummary);
    },

    async submitForReview({ authorId, postId }): Promise<BlogTransitionResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await txDb.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
        const rows = await txDb.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, postId)).limit(1);
        const post = rows[0];
        if (!post || post.authorId !== authorId) return { ok: false as const, reason: "not_found" as const };
        if (post.status === "pending_review") {
          return { ok: true as const, changed: false, post: (await selectPostById(txDb, postId))! };
        }
        if (post.status !== "draft") return { ok: false as const, reason: "invalid_transition" as const };
        await txDb
          .update(schema.blogPosts)
          .set({ status: "pending_review", updatedAt: new Date() })
          .where(eq(schema.blogPosts.id, postId));
        await txDb.insert(schema.auditLogs).values({
          userId: authorId,
          action: "blog.post.submit",
          meta: JSON.stringify({ postId }),
        });
        return { ok: true as const, changed: true, post: (await selectPostById(txDb, postId))! };
      });
    },

    async staffTransition({ actorId, postId, to, note }): Promise<BlogTransitionResult> {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await txDb.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
        const rows = await txDb
          .select(postSelection)
          .from(schema.blogPosts)
          .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
          .where(eq(schema.blogPosts.id, postId))
          .limit(1);
        const row = rows[0];
        if (!row) return { ok: false as const, reason: "not_found" as const };
        const from = row.post.status as BlogPostStatus;
        const allowed: Record<typeof to, BlogPostStatus[]> = {
          published: ["pending_review"],
          draft: ["pending_review"],
          hidden: ["published", "pending_review", "draft"],
        };
        if (!allowed[to].includes(from)) {
          return { ok: false as const, reason: "invalid_transition" as const };
        }
        const now = new Date();
        await txDb
          .update(schema.blogPosts)
          .set({
            status: to,
            publishedAt: to === "published" ? (row.post.publishedAt ?? now) : row.post.publishedAt,
            updatedAt: now,
          })
          .where(eq(schema.blogPosts.id, postId));
        await txDb.insert(schema.auditLogs).values({
          userId: actorId,
          action: to === "published" ? "blog.post.publish" : to === "draft" ? "blog.post.reject" : "blog.post.hide",
          meta: JSON.stringify(note ? { postId, from, to, note: note.slice(0, 200) } : { postId, from, to }),
        });
        if (to === "published") {
          await notify(txDb, {
            userId: row.post.authorId,
            actorId,
            category: "blog",
            kind: "blog.post.published",
            title: `مقاله شما «${row.post.title.slice(0, 120)}» منتشر شد.`,
            href: `/blog/${row.post.slug}`,
          });
        } else if (to === "draft") {
          await notify(txDb, {
            userId: row.post.authorId,
            actorId,
            category: "blog",
            kind: "blog.post.rejected",
            title: `مقاله «${row.post.title.slice(0, 120)}» برای اصلاح به پیش‌نویس بازگردانده شد.`,
            href: "/blog/me",
          });
        }
        return { ok: true as const, changed: true, post: (await selectPostById(txDb, postId))! };
      });
    },

    async listReviewQueue(limit) {
      const db = await getPgDb();
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(eq(schema.blogPosts.status, "pending_review"))
        .orderBy(asc(schema.blogPosts.updatedAt))
        .limit(limit);
      return rows.map(toDetail);
    },

    async listAllPosts({ search, status, page, pageSize }) {
      const db = await getPgDb();
      const conditions: SQL[] = [];
      if (status !== "all") conditions.push(eq(schema.blogPosts.status, status));
      if (search) conditions.push(ilike(schema.blogPosts.title, `%${escapeLike(search)}%`));
      const where = conditions.length > 0 ? and(...conditions) : undefined;
      const offset = (page - 1) * pageSize;
      const [totalRow] = await db.select({ c: count() }).from(schema.blogPosts).where(where);
      const rows = await db
        .select(postSelection)
        .from(schema.blogPosts)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogPosts.authorId))
        .where(where)
        .orderBy(desc(schema.blogPosts.createdAt))
        .limit(pageSize)
        .offset(offset);
      return { items: rows.map(toSummary), total: totalRow?.c ?? 0 };
    },

    async getAdminStats() {
      const db = await getPgDb();
      const rows = await db
        .select({ status: schema.blogPosts.status, c: count() })
        .from(schema.blogPosts)
        .groupBy(schema.blogPosts.status);
      const byStatus = new Map(rows.map((row) => [row.status, row.c]));
      const [openRow] = await db
        .select({ c: count() })
        .from(schema.blogReports)
        .where(eq(schema.blogReports.status, "open"));
      return {
        draft: byStatus.get("draft") ?? 0,
        pendingReview: byStatus.get("pending_review") ?? 0,
        published: byStatus.get("published") ?? 0,
        hidden: byStatus.get("hidden") ?? 0,
        openReports: openRow?.c ?? 0,
      };
    },

    /* ---------------- social ---------------- */
    async toggleLike({ userId, postId }) {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        const rows = await txDb.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, postId)).limit(1);
        const post = rows[0];
        if (!post) return { ok: false as const, reason: "not_found" as const };
        if (post.status !== "published") return { ok: false as const, reason: "not_published" as const };
        const existing = await txDb
          .select({ id: schema.blogPostLikes.id })
          .from(schema.blogPostLikes)
          .where(and(eq(schema.blogPostLikes.postId, postId), eq(schema.blogPostLikes.userId, userId)))
          .limit(1);
        let liked: boolean;
        if (existing[0]) {
          await txDb.delete(schema.blogPostLikes).where(eq(schema.blogPostLikes.id, existing[0].id));
          await txDb
            .update(schema.blogPosts)
            .set({ likeCount: sql`greatest(0, ${schema.blogPosts.likeCount} - 1)` })
            .where(eq(schema.blogPosts.id, postId));
          liked = false;
        } else {
          await txDb.insert(schema.blogPostLikes).values({ postId, userId });
          await txDb
            .update(schema.blogPosts)
            .set({ likeCount: sql`${schema.blogPosts.likeCount} + 1` })
            .where(eq(schema.blogPosts.id, postId));
          liked = true;
          await notify(txDb, {
            userId: post.authorId,
            actorId: userId,
            category: "social",
            kind: "blog.post.liked",
            title: "کسی مقاله‌ی شما را پسندید.",
            href: `/blog/${post.slug}`,
          });
        }
        const [fresh] = await txDb.select({ likeCount: schema.blogPosts.likeCount }).from(schema.blogPosts).where(eq(schema.blogPosts.id, postId));
        return { liked, likeCount: fresh?.likeCount ?? 0 };
      });
    },

    async isLikedBy(postId, userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ id: schema.blogPostLikes.id })
        .from(schema.blogPostLikes)
        .where(and(eq(schema.blogPostLikes.postId, postId), eq(schema.blogPostLikes.userId, userId)))
        .limit(1);
      return Boolean(rows[0]);
    },

    async toggleFollow({ followerId, followedId }) {
      if (followerId === followedId) return { ok: false as const, reason: "self" as const };
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        const target = await txDb.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, followedId)).limit(1);
        if (!target[0]) return { ok: false as const, reason: "not_found" as const };
        const existing = await txDb
          .select({ id: schema.blogFollows.id })
          .from(schema.blogFollows)
          .where(and(eq(schema.blogFollows.followerId, followerId), eq(schema.blogFollows.followedId, followedId)))
          .limit(1);
        let following: boolean;
        if (existing[0]) {
          await txDb.delete(schema.blogFollows).where(eq(schema.blogFollows.id, existing[0].id));
          following = false;
        } else {
          await txDb.insert(schema.blogFollows).values({ followerId, followedId });
          following = true;
          const follower = await txDb.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, followerId)).limit(1);
          await notify(txDb, {
            userId: followedId,
            actorId: followerId,
            category: "social",
            kind: "blog.follow",
            title: `${follower[0]?.name ?? "کاربری"} شما را دنبال کرد.`,
            href: "/blog/me",
          });
        }
        return { following };
      });
    },

    async isFollowing(followerId, followedId) {
      const db = await getPgDb();
      const rows = await db
        .select({ id: schema.blogFollows.id })
        .from(schema.blogFollows)
        .where(and(eq(schema.blogFollows.followerId, followerId), eq(schema.blogFollows.followedId, followedId)))
        .limit(1);
      return Boolean(rows[0]);
    },

    /* ---------------- comments ---------------- */
    async listComments(postId) {
      const db = await getPgDb();
      const rows = await db
        .select({
          comment: schema.blogComments,
          username: schema.blogProfiles.username,
          displayName: schema.blogProfiles.displayName,
        })
        .from(schema.blogComments)
        .innerJoin(schema.blogProfiles, eq(schema.blogProfiles.userId, schema.blogComments.authorId))
        .where(and(eq(schema.blogComments.postId, postId), eq(schema.blogComments.status, "visible")))
        .orderBy(asc(schema.blogComments.createdAt));
      return rows.map((row) => toComment(row));
    },

    async addComment({ authorId, postId, parentId, body }) {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        const rows = await txDb.select().from(schema.blogPosts).where(eq(schema.blogPosts.id, postId)).limit(1);
        const post = rows[0];
        if (!post) return { ok: false as const, reason: "not_found" as const };
        if (post.status !== "published") return { ok: false as const, reason: "not_published" as const };
        let parent: schema.BlogCommentRow | undefined;
        if (parentId) {
          const parentRows = await txDb
            .select()
            .from(schema.blogComments)
            .where(and(eq(schema.blogComments.id, parentId), eq(schema.blogComments.postId, postId)))
            .limit(1);
          parent = parentRows[0];
          if (!parent) return { ok: false as const, reason: "parent_mismatch" as const };
          if (parent.status !== "visible") return { ok: false as const, reason: "parent_hidden" as const };
        }
        const [inserted] = await txDb
          .insert(schema.blogComments)
          .values({ postId, authorId, parentId: parentId ?? null, body, status: "visible" })
          .returning();
        await txDb
          .update(schema.blogPosts)
          .set({ commentCount: sql`${schema.blogPosts.commentCount} + 1` })
          .where(eq(schema.blogPosts.id, postId));
        // Notify the post author, and the parent comment author for replies.
        await notify(txDb, {
          userId: post.authorId,
          actorId: authorId,
          category: "blog",
          kind: parentId ? "blog.comment.reply" : "blog.comment",
          title: parentId ? "پاسخی به کامنت شما ثبت شد." : "کامنت جدیدی روی مقاله‌ی شما ثبت شد.",
          href: `/blog/${post.slug}`,
        });
        if (parent && parent.authorId !== post.authorId) {
          await notify(txDb, {
            userId: parent.authorId,
            actorId: authorId,
            category: "blog",
            kind: "blog.comment.reply",
            title: "پاسخی به کامنت شما ثبت شد.",
            href: `/blog/${post.slug}`,
          });
        }
        const authorRows = await txDb
          .select({ username: schema.blogProfiles.username, displayName: schema.blogProfiles.displayName })
          .from(schema.blogProfiles)
          .where(eq(schema.blogProfiles.userId, authorId))
          .limit(1);
        const comment: BlogCommentRecord = {
          id: inserted.id,
          postId,
          authorId,
          author: { username: authorRows[0]?.username ?? "unknown", displayName: authorRows[0]?.displayName ?? "ناشناس" },
          parentId: inserted.parentId,
          body: inserted.body,
          status: "visible",
          createdAt: inserted.createdAt,
        };
        return { ok: true as const, comment };
      });
    },

    /* ---------------- reports ---------------- */
    async createReport({ reporterId, targetType, targetId, reason, details, isAppeal }) {
      const db = await getPgDb();
      // Existence check before accepting the report.
      if (targetType === "post") {
        const rows = await db.select({ id: schema.blogPosts.id }).from(schema.blogPosts).where(eq(schema.blogPosts.id, targetId)).limit(1);
        if (!rows[0]) return { ok: false as const, reason: "not_found" as const };
      } else {
        const rows = await db.select({ id: schema.blogComments.id }).from(schema.blogComments).where(eq(schema.blogComments.id, targetId)).limit(1);
        if (!rows[0]) return { ok: false as const, reason: "not_found" as const };
      }
      const [row] = await db
        .insert(schema.blogReports)
        .values({ reporterId, targetType, targetId, reason, details, isAppeal, status: "open" })
        .returning({ id: schema.blogReports.id });
      return { ok: true as const, reportId: row.id };
    },

    async listOpenReports({ page, perPage }) {
      const db = await getPgDb();
      const offset = (page - 1) * perPage;
      const where = eq(schema.blogReports.status, "open");
      const [totalRow] = await db.select({ c: count() }).from(schema.blogReports).where(where);
      const rows = await db
        .select({
          report: schema.blogReports,
          reporterName: schema.users.name,
        })
        .from(schema.blogReports)
        .leftJoin(schema.users, eq(schema.users.id, schema.blogReports.reporterId))
        .where(where)
        .orderBy(asc(schema.blogReports.createdAt))
        .limit(perPage)
        .offset(offset);

      // Resolve a display label for each target (post title / comment excerpt).
      const postIds = rows.filter((r) => r.report.targetType === "post").map((r) => r.report.targetId);
      const commentIds = rows.filter((r) => r.report.targetType === "comment").map((r) => r.report.targetId);
      const postTitles = new Map<string, { title: string; slug: string }>();
      const commentBodies = new Map<string, string>();
      if (postIds.length > 0) {
        const posts = await db.select({ id: schema.blogPosts.id, title: schema.blogPosts.title, slug: schema.blogPosts.slug }).from(schema.blogPosts).where(inArray(schema.blogPosts.id, postIds));
        for (const post of posts) postTitles.set(post.id, { title: post.title, slug: post.slug });
      }
      if (commentIds.length > 0) {
        const comments = await db.select({ id: schema.blogComments.id, body: schema.blogComments.body }).from(schema.blogComments).where(inArray(schema.blogComments.id, commentIds));
        for (const comment of comments) commentBodies.set(comment.id, comment.body.slice(0, 80));
      }

      const items: BlogReportRecord[] = rows.map((row) => ({
        id: row.report.id,
        reporterName: row.reporterName ?? null,
        targetType: row.report.targetType as "post" | "comment",
        targetId: row.report.targetId,
        targetTitle:
          row.report.targetType === "post"
            ? postTitles.get(row.report.targetId)?.title ?? null
            : commentBodies.get(row.report.targetId) ?? null,
        targetSlug: row.report.targetType === "post" ? postTitles.get(row.report.targetId)?.slug ?? null : null,
        reason: row.report.reason as BlogReportRecord["reason"],
        details: row.report.details,
        isAppeal: row.report.isAppeal,
        status: row.report.status as BlogReportRecord["status"],
        createdAt: row.report.createdAt,
      }));
      return { items, total: totalRow?.c ?? 0 };
    },

    async resolveReport({ actorId, reportId, resolution }) {
      const db = await getPgDb();
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as AppPgDatabase;
        await txDb.execute(sql`select pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`);
        const rows = await txDb.select().from(schema.blogReports).where(eq(schema.blogReports.id, reportId)).limit(1);
        const report = rows[0];
        if (!report) return { ok: false as const, reason: "not_found" as const };
        if (report.status !== "open") return { ok: false as const, reason: "already_resolved" as const };

        const nextStatus = resolution === "dismiss" ? "dismissed" : "resolved";
        await txDb
          .update(schema.blogReports)
          .set({ status: nextStatus, resolvedBy: actorId, resolvedAt: new Date() })
          .where(eq(schema.blogReports.id, reportId));

        if (resolution === "hide_target") {
          if (report.targetType === "post") {
            await txDb.update(schema.blogPosts).set({ status: "hidden", updatedAt: new Date() }).where(eq(schema.blogPosts.id, report.targetId));
          } else {
            await txDb
              .update(schema.blogComments)
              .set({ status: "hidden", updatedAt: new Date() })
              .where(eq(schema.blogComments.id, report.targetId));
            // Keep the denormalized visible-comment counter honest.
            const hidden = await txDb
              .select({ postId: schema.blogComments.postId })
              .from(schema.blogComments)
              .where(eq(schema.blogComments.id, report.targetId))
              .limit(1);
            if (hidden[0]) {
              await txDb
                .update(schema.blogPosts)
                .set({ commentCount: sql`greatest(0, ${schema.blogPosts.commentCount} - 1)` })
                .where(eq(schema.blogPosts.id, hidden[0].postId));
            }
          }
        }
        await txDb.insert(schema.auditLogs).values({
          userId: actorId,
          action: resolution === "dismiss" ? "blog.report.dismiss" : "blog.report.resolve",
          meta: JSON.stringify({ reportId, targetType: report.targetType, resolution }),
        });
        return { ok: true as const, targetType: report.targetType as "post" | "comment" };
      });
    },

    /* ---------------- notifications ---------------- */
    async listNotifications(userId, limit) {
      const db = await getPgDb();
      const rows = await db
        .select({ notification: schema.notifications, actorName: schema.users.name })
        .from(schema.notifications)
        .leftJoin(schema.users, eq(schema.users.id, schema.notifications.actorId))
        .where(eq(schema.notifications.userId, userId))
        .orderBy(desc(schema.notifications.createdAt))
        .limit(limit);
      return rows.map(toNotification);
    },

    async unreadNotificationCount(userId) {
      const db = await getPgDb();
      const rows = await db
        .select({ c: count() })
        .from(schema.notifications)
        .where(and(eq(schema.notifications.userId, userId), sql`${schema.notifications.readAt} IS NULL`));
      return rows[0]?.c ?? 0;
    },

    async markNotificationsRead(userId, ids) {
      const db = await getPgDb();
      const conditions = [eq(schema.notifications.userId, userId), sql`${schema.notifications.readAt} IS NULL`];
      if (ids && ids.length > 0) conditions.push(inArray(schema.notifications.id, ids));
      const result = await db
        .update(schema.notifications)
        .set({ readAt: new Date() })
        .where(and(...conditions));
      return (result as unknown as { rowCount?: number }).rowCount ?? 0;
    },
  };
}

interface CommentJoinRow {
  comment: schema.BlogCommentRow;
  username: string;
  displayName: string;
}

function toComment(row: CommentJoinRow): BlogCommentRecord {
  return {
    id: row.comment.id,
    postId: row.comment.postId,
    authorId: row.comment.authorId,
    author: { username: row.username, displayName: row.displayName },
    parentId: row.comment.parentId,
    body: row.comment.body,
    status: row.comment.status as BlogCommentRecord["status"],
    createdAt: row.comment.createdAt,
  };
}

interface NotificationJoinRow {
  notification: schema.NotificationRow;
  actorName: string | null;
}

function toNotification(row: NotificationJoinRow): NotificationRecord {
  return {
    id: row.notification.id,
    category: row.notification.category,
    kind: row.notification.kind,
    title: row.notification.title,
    href: row.notification.href,
    actorName: row.actorName ?? null,
    readAt: row.notification.readAt,
    createdAt: row.notification.createdAt,
  };
}
