// Nova Blog & social features (Phase 3): profile, post lifecycle, feeds,
// likes, follows, threaded comments, reports and notifications — against the
// embedded PostgreSQL engine (PGlite) like the other suites. Only the Auth.js
// session read is mocked; everything after it is the real code path.
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories, isUniqueViolationError, type AppRepositories } from "@/server/repositories";
import { resetRateLimits } from "@/lib/rate-limit";
import {
  addComment,
  BlogServiceError,
  createPostDraft,
  hidePost,
  listFeed,
  parsePostInput,
  publishPost,
  rejectPostToDraft,
  reportContent,
  resolveReport,
  saveOwnProfile,
  submitPostForReview,
  toggleAuthorFollow,
  togglePostLike,
  validateUsername,
} from "@/server/services/blog";
import type { AuthorizedAdmin } from "@/server/authz/session";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("@/auth", () => ({ auth: authMock }));

let repos: AppRepositories;
let seq = 0;

async function makeUser(name: string, roles: string[] = []) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `blog-${seq}-${Date.now()}@example.test`,
    passwordHash: await hash("correct-horse-battery", 4),
  });
  if (roles.length > 0) {
    const db = await getPgDb();
    for (const role of roles) {
      await db.insert(schema.userRoles).values({ userId: user.id, role }).onConflictDoNothing();
    }
  }
  return user;
}

function signInAs(userId: number) {
  authMock.mockResolvedValue({ user: { id: String(userId), name: "x", email: "x@example.test" } });
}

function signOut() {
  authMock.mockResolvedValue(null);
}

function actor(userId: number, roles: string[]): AuthorizedAdmin {
  return { status: "authorized", userId, name: "staff", email: "staff@example.test", roles };
}

async function auditCount(action: string): Promise<number> {
  const db = await getPgDb();
  const rows = await db.select().from(schema.auditLogs).where(sql`${schema.auditLogs.action} = ${action}`);
  return rows.length;
}

async function makePublishedPost(authorId: number, overrides: Partial<{ title: string; excerpt: string; body: string }> = {}) {
  const title = overrides.title ?? "مقاله تست خواندنی";
  const post = await repos.blog.createDraft(authorId, {
    title,
    excerpt: overrides.excerpt ?? "خلاصه",
    bodyMarkdown: overrides.body ?? "متن مقاله برای تست انتشار و فیدها؛ حداقل بیست نویسه لازم است.",
  });
  await repos.blog.submitForReview({ authorId, postId: post.id });
  const result = await repos.blog.staffTransition({ actorId: authorId, postId: post.id, to: "published" });
  if (!result.ok) throw new Error("failed to publish fixture post");
  return result.post;
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(async () => {
  authMock.mockReset();
  resetRateLimits(); // user ids restart at 1 per truncate, so buckets would leak across tests
  const db = await getPgDb();
  await db.execute(
    sql`truncate table blog_reports, notifications, blog_post_likes, blog_comments, blog_follows, blog_posts, blog_profiles, audit_logs, user_roles, users restart identity cascade`,
  );
});

describe("username & post input validation", () => {
  it("accepts valid usernames and rejects invalid or reserved ones", () => {
    expect(validateUsername("  Sara_Code9  ")).toBe("sara_code9");
    expect(() => validateUsername("has-hyphen")).toThrow(BlogServiceError);
    expect(() => validateUsername("ab")).toThrow(BlogServiceError);
    expect(() => validateUsername("has space")).toThrow(BlogServiceError);
    expect(() => validateUsername("admin")).toThrow(BlogServiceError);
    expect(() => validateUsername("blog")).toThrow(BlogServiceError);
  });

  it("enforces title/body limits", () => {
    expect(() => parsePostInput({ title: "سلام", excerpt: "", bodyMarkdown: "این متن حداقل بیست نویسه دارد برای تست." })).toThrow(BlogServiceError);
    expect(() => parsePostInput({ title: "یک عنوان به اندازه کافی طولانی", excerpt: "", bodyMarkdown: "کوتاه" })).toThrow(BlogServiceError);
    const parsed = parsePostInput({ title: "یک عنوان به اندازه کافی طولانی", excerpt: "x".repeat(280), bodyMarkdown: "این متن حداقل بیست نویسه دارد برای تست." });
    expect(parsed.title).toBe("یک عنوان به اندازه کافی طولانی");
  });
});

describe("profiles", () => {
  it("creates and updates an author profile; username is unique", async () => {
    const alice = await makeUser("Alice");
    signInAs(alice.id);

    const created = await saveOwnProfile({ username: "alice_dev", displayName: "آلیس", bio: "برنامه‌نویس" });
    expect(created.username).toBe("alice_dev");

    const updated = await saveOwnProfile({ username: "alice_dev", displayName: "آلیس دوم", bio: "" });
    expect(updated.displayName).toBe("آلیس دوم");
    expect(updated.bio).toBe("");

    const bob = await makeUser("Bob");
    signInAs(bob.id);
    await expect(saveOwnProfile({ username: "alice_dev", displayName: "باب", bio: "" })).rejects.toThrow(/قبلاً گرفته شده/);
  });

  it("surfaces the unique-violation helper for direct repository races", async () => {
    const alice = await makeUser("Alice");
    const bob = await makeUser("Bob");
    await repos.blog.upsertOwnProfile({ userId: alice.id, username: "shared_name", displayName: "آلیس", bio: "" });
    const error = await repos.blog.upsertOwnProfile({ userId: bob.id, username: "shared_name", displayName: "باب", bio: "" }).catch((caught: unknown) => caught);
    expect(isUniqueViolationError(error)).toBe(true);
  });
});

describe("post lifecycle & visibility", () => {
  it("requires a profile before creating a draft", async () => {
    const user = await makeUser("Writer");
    signInAs(user.id);
    await expect(
      createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." }),
    ).rejects.toThrow(/پروفایل/);
  });

  it("draft → pending_review → published, with audit rows", async () => {
    const user = await makeUser("Writer");
    const reviewer = await makeUser("Reviewer", ["reviewer"]);
    signInAs(user.id);
    await saveOwnProfile({ username: "writer1", displayName: "نویسنده", bio: "" });

    const post = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "خلاصه", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    expect(post.status).toBe("draft");

    const submitted = await submitPostForReview(post.id);
    expect(submitted.status).toBe("pending_review");

    // Idempotent re-submit: no transition, no extra audit row.
    const before = await auditCount("blog.post.submit");
    const resubmitted = await submitPostForReview(post.id);
    expect(resubmitted.status).toBe("pending_review");
    expect(await auditCount("blog.post.submit")).toBe(before);

    signOut();
    const published = await publishPost(actor(reviewer.id, ["reviewer"]), post.id);
    expect(published.status).toBe("published");
    expect(published.publishedAt).not.toBeNull();
    expect(await auditCount("blog.post.publish")).toBe(1);
  });

  it("hides non-published posts from guests but not the author or staff", async () => {
    const user = await makeUser("Writer");
    const reviewer = await makeUser("Reviewer", ["reviewer"]);
    signInAs(user.id);
    await saveOwnProfile({ username: "writer2", displayName: "نویسنده", bio: "" });
    const post = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });

    // Guest: not visible.
    signOut();
    expect(await repos.blog.getPostBySlug(post.slug, null, false)).toBeNull();
    // Author: visible.
    signInAs(user.id);
    expect((await repos.blog.getPostBySlug(post.slug, user.id, false))?.id).toBe(post.id);
    // Staff with review permission: visible.
    expect((await repos.blog.getPostBySlug(post.slug, reviewer.id, true))?.id).toBe(post.id);
  });

  it("enforces the review permission for publishing (writer cannot publish)", async () => {
    const user = await makeUser("Writer", ["writer"]);
    signInAs(user.id);
    await saveOwnProfile({ username: "writer3", displayName: "نویسنده", bio: "" });
    const post = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    await submitPostForReview(post.id);

    await expect(publishPost(actor(user.id, ["writer"]), post.id)).rejects.toThrow(BlogServiceError);
    expect((await repos.blog.getPostById(post.id))?.status).toBe("pending_review");
  });

  it("reject returns a pending post to draft and hide takes it off the site", async () => {
    const user = await makeUser("Writer");
    const reviewer = await makeUser("Reviewer", ["reviewer"]);
    const moderator = await makeUser("Mod", ["moderator"]);
    signInAs(user.id);
    await saveOwnProfile({ username: "writer4", displayName: "نویسنده", bio: "" });

    const first = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    await submitPostForReview(first.id);
    const rejected = await rejectPostToDraft(actor(reviewer.id, ["reviewer"]), first.id, "نیاز به اصلاح دارد");
    expect(rejected.status).toBe("draft");
    expect(await auditCount("blog.post.reject")).toBe(1);

    const published = await makePublishedPost(user.id, { title: "مقاله منتشر شده برای تست مخفی" });
    const hidden = await hidePost(actor(moderator.id, ["moderator"]), published.id);
    expect(hidden.status).toBe("hidden");
    expect(await auditCount("blog.post.hide")).toBe(1);
    // Guests can no longer read it.
    signOut();
    expect(await repos.blog.getPostBySlug(published.slug, null, false)).toBeNull();
  });

  it("writer can edit own draft but not published posts", async () => {
    const user = await makeUser("Writer");
    signInAs(user.id);
    await saveOwnProfile({ username: "writer5", displayName: "نویسنده", bio: "" });
    const draft = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    const updated = await repos.blog.updateOwnPost({
      authorId: user.id,
      postId: draft.id,
      patch: { title: "عنوان جدید به اندازه کافی طولانی است" },
    });
    expect(updated.ok).toBe(true);

    const published = await makePublishedPost(user.id, { title: "مقاله منتشر شده برای ویرایش" });
    const blocked = await repos.blog.updateOwnPost({ authorId: user.id, postId: published.id, patch: { title: "عنوان تازه به اندازه کافی طولانی است" } });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toBe("not_editable");
  });
});

describe("feeds", () => {
  it("latest lists published posts newest first; popular orders by likes", async () => {
    const user = await makeUser("Writer");
    const fan = await makeUser("Fan");
    signInAs(user.id);
    await saveOwnProfile({ username: "feedwriter", displayName: "نویسنده", bio: "" });

    const older = await makePublishedPost(user.id, { title: "مقاله قدیمی‌تر برای تست فید" });
    const newer = await makePublishedPost(user.id, { title: "مقاله جدیدتر برای تست فید" });
    const db0 = await getPgDb();
    await db0
      .update(schema.blogPosts)
      .set({ publishedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) })
      .where(sql`${schema.blogPosts.id} = ${older.id}`);

    signOut();
    const latest = await listFeed("latest", null, 1);
    const slugs = latest.result.items.map((post) => post.slug);
    expect(slugs.indexOf(newer.slug)).toBeLessThan(slugs.indexOf(older.slug));

    // Like the older post to push it to the top of "popular".
    signInAs(fan.id);
    await togglePostLike(older.id);
    const popular = await listFeed("popular", fan.id, 1);
    expect(popular.result.items[0]?.slug).toBe(older.slug);

    // Non-published posts never appear.
    expect(latest.result.items.every((post) => post.status === "published")).toBe(true);
  });

  it("foryou shows followed authors' posts to signed-in followers only", async () => {
    const author = await makeUser("Author");
    const follower = await makeUser("Follower");
    signInAs(author.id);
    await saveOwnProfile({ username: "feedauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id, { title: "مقاله نویسنده دنبال‌شده برای تست" });

    // Follower follows the author.
    signInAs(follower.id);
    await toggleAuthorFollow(author.id);
    const foryou = await listFeed("foryou", follower.id, 1);
    expect(foryou.result.items.map((item) => item.slug)).toContain(post.slug);

    // A stranger sees the latest feed as fallback for foryou.
    const stranger = await makeUser("Stranger");
    signInAs(stranger.id);
    const fallback = await listFeed("foryou", stranger.id, 1);
    expect(fallback.feed).toBe("foryou");
    expect(fallback.result.items.length).toBeGreaterThan(0); // fallback = latest
  });
});

describe("likes, follows, comments, notifications", () => {
  it("toggleLike updates the counter and notifies the post author", async () => {
    const author = await makeUser("Author");
    const fan = await makeUser("Fan");
    signInAs(author.id);
    await saveOwnProfile({ username: "likeauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);

    signInAs(fan.id);
    const liked = await togglePostLike(post.id);
    expect(liked.liked).toBe(true);
    expect(liked.likeCount).toBe(1);

    const notifications = await repos.blog.listNotifications(author.id, 10);
    expect(notifications.some((item) => item.kind === "blog.post.liked")).toBe(true);
    expect(await repos.blog.unreadNotificationCount(author.id)).toBe(1);

    const unliked = await togglePostLike(post.id);
    expect(unliked.liked).toBe(false);
    expect(unliked.likeCount).toBe(0);

    // Mark all read clears the unread badge.
    expect(await repos.blog.markNotificationsRead(author.id, null)).toBe(1);
    expect(await repos.blog.unreadNotificationCount(author.id)).toBe(0);
  });

  it("like is rejected on draft posts", async () => {
    const author = await makeUser("Author");
    signInAs(author.id);
    await saveOwnProfile({ username: "likeauthor2", displayName: "نویسنده", bio: "" });
    const draft = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    signInAs(author.id);
    await expect(togglePostLike(draft.id)).rejects.toThrow(BlogServiceError);
  });

  it("follow is rejected for self and toggles for others; follow notifies", async () => {
    const author = await makeUser("Author");
    const fan = await makeUser("Fan");
    signInAs(fan.id);
    await expect(toggleAuthorFollow(fan.id)).rejects.toThrow(BlogServiceError);
    const followed = await toggleAuthorFollow(author.id);
    expect(followed.following).toBe(true);
    expect(await repos.blog.isFollowing(fan.id, author.id)).toBe(true);
    const notifications = await repos.blog.listNotifications(author.id, 10);
    expect(notifications.some((item) => item.kind === "blog.follow")).toBe(true);
    const unfollowed = await toggleAuthorFollow(author.id);
    expect(unfollowed.following).toBe(false);
  });

  it("comments: post comment notifies author; reply notifies both; counts track", async () => {
    const author = await makeUser("Author");
    const commenter = await makeUser("Commenter");
    const replier = await makeUser("Replier");
    signInAs(author.id);
    await saveOwnProfile({ username: "commentauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);

    signInAs(commenter.id);
    const comment = await addComment({ postId: post.id, body: "کامنت اول" });
    expect(comment.body).toBe("کامنت اول");
    expect((await repos.blog.getPostById(post.id))?.commentCount).toBe(1);

    signInAs(replier.id);
    await addComment({ postId: post.id, parentId: comment.id, body: "پاسخ به کامنت اول" });
    expect((await repos.blog.getPostById(post.id))?.commentCount).toBe(2);

    const authorNotifications = await repos.blog.listNotifications(author.id, 10);
    expect(authorNotifications.filter((item) => item.kind === "blog.comment" || item.kind === "blog.comment.reply")).toHaveLength(2);
    const commenterNotifications = await repos.blog.listNotifications(commenter.id, 10);
    expect(commenterNotifications.some((item) => item.kind === "blog.comment.reply")).toBe(true);

    // Commenting on a missing/draft post is refused.
    const db = await getPgDb();
    await db.update(schema.blogPosts).set({ status: "draft" }).where(sql`${schema.blogPosts.id} = ${post.id}`);
    await expect(addComment({ postId: post.id, body: "روی پیش‌نویس" })).rejects.toThrow(BlogServiceError);
  });
});

describe("reports & moderation", () => {
  it("createReport validates the target; hide_target hides it; audit is written", async () => {
    const author = await makeUser("Author");
    const reporter = await makeUser("Reporter");
    const moderator = await makeUser("Mod", ["moderator"]);
    signInAs(author.id);
    await saveOwnProfile({ username: "reportauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);

    signInAs(reporter.id);
    await expect(
      reportContent({ targetType: "post", targetId: randomUUID(), reason: "spam", details: "" }),
    ).rejects.toThrow(BlogServiceError);

    const created = await reportContent({ targetType: "post", targetId: post.id, reason: "spam", details: "تبلیغ" });
    expect(created.ok).toBe(true);

    const queue = await repos.blog.listOpenReports({ page: 1, perPage: 10 });
    expect(queue.total).toBe(1);
    expect(queue.items[0]?.targetSlug).toBe(post.slug);

    const resolved = await resolveReport(actor(moderator.id, ["moderator"]), queue.items[0]!.id, "hide_target");
    expect(resolved.ok).toBe(true);
    expect((await repos.blog.getPostById(post.id))?.status).toBe("hidden");
    expect(await auditCount("blog.report.resolve")).toBe(1);

    // Resolving twice is rejected.
    await expect(resolveReport(actor(moderator.id, ["moderator"]), queue.items[0]!.id, "dismiss")).rejects.toThrow(BlogServiceError);
  });

  it("dismiss closes the report without hiding the target", async () => {
    const author = await makeUser("Author");
    const reporter = await makeUser("Reporter");
    const moderator = await makeUser("Mod", ["moderator"]);
    signInAs(author.id);
    await saveOwnProfile({ username: "dismissauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);

    signInAs(reporter.id);
    const created = await reportContent({ targetType: "post", targetId: post.id, reason: "other", details: "" });
    const queue = await repos.blog.listOpenReports({ page: 1, perPage: 10 });
    await resolveReport(actor(moderator.id, ["moderator"]), queue.items[0]!.id, "dismiss");
    expect((await repos.blog.getPostById(post.id))?.status).toBe("published");
    expect(await auditCount("blog.report.dismiss")).toBe(1);
  });

  it("report resolution requires the moderator permission", async () => {
    const author = await makeUser("Author");
    signInAs(author.id);
    await saveOwnProfile({ username: "modgateauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);
    await reportContent({ targetType: "post", targetId: post.id, reason: "abuse", details: "" });
    const queue = await repos.blog.listOpenReports({ page: 1, perPage: 10 });

    // A reviewer (no moderate permission) cannot resolve reports.
    const reviewer = await makeUser("Reviewer", ["reviewer"]);
    await expect(resolveReport(actor(reviewer.id, ["reviewer"]), queue.items[0]!.id, "dismiss")).rejects.toThrow(BlogServiceError);
  });
});

describe("rate limiting", () => {
  it("refuses social actions past the per-minute cap", async () => {
    const author = await makeUser("Author");
    const fan = await makeUser("Fan");
    signInAs(author.id);
    await saveOwnProfile({ username: "ratelimitauthor", displayName: "نویسنده", bio: "" });
    const post = await makePublishedPost(author.id);

    signInAs(fan.id);
    for (let i = 0; i < 30; i += 1) {
      await togglePostLike(post.id);
    }
    await expect(togglePostLike(post.id)).rejects.toThrow(/زیاد است/);
  });
});

describe("admin aggregates", () => {
  it("getAdminStats counts by status and open reports", async () => {
    const author = await makeUser("Author");
    signInAs(author.id);
    await saveOwnProfile({ username: "statsauthor", displayName: "نویسنده", bio: "" });
    await makePublishedPost(author.id, { title: "مقاله اول برای آمار" });
    await makePublishedPost(author.id, { title: "مقاله دوم برای آمار" });
    const draft = await createPostDraft({ title: "عنوان به اندازه کافی طولانی است", excerpt: "", bodyMarkdown: "متن مقاله به اندازه کافی طولانی برای تست است." });
    await reportContent({ targetType: "post", targetId: draft.id, reason: "other", details: "" });

    const stats = await repos.blog.getAdminStats();
    expect(stats.published).toBe(2);
    expect(stats.draft).toBe(1);
    expect(stats.openReports).toBe(1);
  });
});
