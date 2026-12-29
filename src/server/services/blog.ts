// Nova Blog & social features (Phase 3).
//
// Layering: public pages and server actions call these use cases. Personal
// writes require an active account (the account-lifecycle guard); staff
// transitions (publish/reject/hide, report resolution) require the matching
// fine-grained admin permission, checked here — never trusted from the
// client. Every privileged write is audited by the repository in the same
// transaction. Social mutations are rate-limited per user.
import { getActiveAccount, type ActiveAccount } from "@/server/authz/account";
import { can, type AdminPermission } from "@/server/authz/permissions";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { BLOG_ACTION_LIMIT, BLOG_POST_LIMIT, checkRateLimit } from "@/lib/rate-limit";
import { getRepositories, isUniqueViolationError } from "@/server/repositories";
import type {
  BlogCommentRecord,
  BlogFeed,
  BlogPostDetail,
  BlogPostListResult,
  BlogPostSummary,
  BlogProfileRecord,
  BlogReportReason,
  BlogReportResolution,
  NotificationRecord,
} from "@/server/repositories";

export const BLOG_PAGE_SIZE = 12;
export const COMMENT_PAGE_SIZE = 100;
const MAX_TITLE = 180;
const MAX_EXCERPT = 280;
const MAX_BODY = 20_000;
const MAX_BIO = 280;
const MAX_DISPLAY_NAME = 80;
const MAX_COMMENT = 2_000;
const MAX_DETAILS = 1_000;
const MAX_SEARCH = 100;
const MAX_PAGE = 10_000;

export const BLOG_FEEDS = ["latest", "popular", "foryou"] as const satisfies readonly BlogFeed[];

/** Reasons a report can cite; also the allowlist for the appeal flag semantics. */
export const REPORT_REASONS: readonly BlogReportReason[] = [
  "spam",
  "abuse",
  "misinformation",
  "copyright",
  "appeal",
  "other",
];

export type BlogServiceErrorCode =
  | "unauthenticated"
  | "invalid"
  | "not_found"
  | "forbidden"
  | "rate_limited"
  | "conflict";

export class BlogServiceError extends Error {
  code: BlogServiceErrorCode;
  constructor(code: BlogServiceErrorCode, message: string) {
    super(message);
    this.name = "BlogServiceError";
    this.code = code;
  }
}

function assertActive(account: ActiveAccount | null): ActiveAccount {
  if (!account) {
    throw new BlogServiceError("unauthenticated", "برای این کار باید وارد شوید.");
  }
  return account;
}

async function requireAccount(): Promise<ActiveAccount> {
  const access = await getActiveAccount();
  if (access.status !== "active") {
    throw new BlogServiceError(
      "unauthenticated",
      access.status === "disabled" ? "حساب شما غیرفعال شده است." : "برای این کار باید وارد شوید.",
    );
  }
  return access.account;
}

function assertBlogPermission(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) {
    throw new BlogServiceError("forbidden", "شما اجازه‌ی این کار را ندارید.");
  }
}

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ");
}

/* ------------------------------ profiles ------------------------------ */

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
/** Routes and product surfaces a username must never shadow. */
const RESERVED_USERNAMES = new Set([
  "admin",
  "blog",
  "new",
  "me",
  "edit",
  "author",
  "api",
  "settings",
  "codenova",
  "help",
  "support",
  "www",
  "mail",
  "null",
  "undefined",
]);

export function validateUsername(raw: string): string {
  const username = raw.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    throw new BlogServiceError("invalid", "نام کاربری باید ۳ تا ۳۲ نویسه و فقط شامل حروف انگلیسی کوچک، عدد و _ باشد.");
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw new BlogServiceError("invalid", "این نام کاربری رزرو شده است.");
  }
  return username;
}

export async function getOwnProfile() {
  const account = await requireAccount();
  return getRepositories().blog.getProfileByUserId(account.id);
}

export async function saveOwnProfile(input: unknown) {
  const account = await requireAccount();
  const body = (input ?? {}) as Record<string, unknown>;
  const username = validateUsername(typeof body.username === "string" ? body.username : "");
  const displayName = stripControlChars(typeof body.displayName === "string" ? body.displayName : "").trim();
  const bio = stripControlChars(typeof body.bio === "string" ? body.bio : "").trim();
  if (displayName.length < 2 || displayName.length > MAX_DISPLAY_NAME) {
    throw new BlogServiceError("invalid", `نام نمایشی باید بین ۲ تا ${MAX_DISPLAY_NAME} نویسه باشد.`);
  }
  if (bio.length > MAX_BIO) {
    throw new BlogServiceError("invalid", `بیو حداکثر ${MAX_BIO} نویسه می‌تواند باشد.`);
  }
  try {
    return await getRepositories().blog.upsertOwnProfile({ userId: account.id, username, displayName, bio });
  } catch (error) {
    if (isUniqueViolationError(error)) {
      throw new BlogServiceError("conflict", "این نام کاربری قبلاً گرفته شده است.");
    }
    throw error;
  }
}

export async function getAuthorPage(username: string, viewerId: number | null, viewerCanModerate: boolean, page: number) {
  const profile = await getRepositories().blog.getProfileByUsername(username);
  if (!profile) return null;
  const pageSafe = Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1;
  const [followerCount, followingCount, viewerFollows, posts] = await Promise.all([
    getRepositories().blog.countFollowers(profile.userId),
    getRepositories().blog.countFollowing(profile.userId),
    viewerId !== null ? getRepositories().blog.isFollowing(viewerId, profile.userId) : Promise.resolve(false),
    getRepositories().blog.listAuthorPosts({ username, viewerId, viewerCanModerate, page: pageSafe, pageSize: BLOG_PAGE_SIZE }),
  ]);
  return { profile, followerCount, followingCount, viewerFollows, posts: posts! };
}

/* ------------------------------ posts ------------------------------ */

export interface ParsedPostInput {
  title: string;
  excerpt: string;
  bodyMarkdown: string;
}

export function parsePostInput(input: unknown): ParsedPostInput {
  const body = (input ?? {}) as Record<string, unknown>;
  const title = stripControlChars(typeof body.title === "string" ? body.title : "").trim();
  const excerpt = stripControlChars(typeof body.excerpt === "string" ? body.excerpt : "").trim();
  const bodyMarkdown = typeof body.bodyMarkdown === "string" ? body.bodyMarkdown.trim() : "";
  if (title.length < 5 || title.length > MAX_TITLE) {
    throw new BlogServiceError("invalid", `عنوان باید بین ۵ تا ${MAX_TITLE} نویسه باشد.`);
  }
  if (excerpt.length > MAX_EXCERPT) {
    throw new BlogServiceError("invalid", `خلاصه حداکثر ${MAX_EXCERPT} نویسه می‌تواند باشد.`);
  }
  if (bodyMarkdown.length < 20 || bodyMarkdown.length > MAX_BODY) {
    throw new BlogServiceError("invalid", `متن مقاله باید بین ۲۰ تا ${MAX_BODY} نویسه باشد.`);
  }
  return { title, excerpt, bodyMarkdown };
}

function assertPostRateLimit(userId: number): void {
  const result = checkRateLimit(`blog:create:${userId}`, BLOG_POST_LIMIT.limit, BLOG_POST_LIMIT.windowMs);
  if (!result.ok) {
    throw new BlogServiceError("rate_limited", "شما به سقف ساخت مقاله در این بازه رسیده‌اید؛ بعداً دوباره تلاش کنید.");
  }
}

function assertActionRateLimit(userId: number): void {
  const result = checkRateLimit(`blog:action:${userId}`, BLOG_ACTION_LIMIT.limit, BLOG_ACTION_LIMIT.windowMs);
  if (!result.ok) {
    throw new BlogServiceError("rate_limited", "تعداد درخواست‌های شما زیاد است؛ کمی بعد دوباره تلاش کنید.");
  }
}

/** Creating a post requires an active account WITH a blog profile. */
export async function createPostDraft(input: unknown) {
  const account = await requireAccount();
  const profile = await getRepositories().blog.getProfileByUserId(account.id);
  if (!profile) {
    throw new BlogServiceError("invalid", "ابتدا پروفایل نویسنده‌ی خود را بسازید (/blog/me).");
  }
  assertPostRateLimit(account.id);
  const parsed = parsePostInput(input);
  return getRepositories().blog.createDraft(account.id, parsed);
}

export async function updatePost(postId: string, input: unknown) {
  const account = await requireAccount();
  const parsed = parsePostInput(input);
  const result = await getRepositories().blog.updateOwnPost({ authorId: account.id, postId, patch: parsed });
  if (!result.ok) {
    throw new BlogServiceError(
      result.reason === "not_found" ? "not_found" : "invalid",
      result.reason === "not_found" ? "مقاله پیدا نشد." : "این مقاله در وضعیت فعلی قابل ویرایش نیست.",
    );
  }
  return result.post;
}

export async function submitPostForReview(postId: string) {
  const account = await requireAccount();
  assertActionRateLimit(account.id);
  const result = await getRepositories().blog.submitForReview({ authorId: account.id, postId });
  if (!result.ok) {
    throw new BlogServiceError(
      result.reason === "not_found" ? "not_found" : "invalid",
      result.reason === "not_found" ? "مقاله پیدا نشد." : "فقط مقاله‌ی پیش‌نویس قابل ارسال برای بازبینی است.",
    );
  }
  return result.post;
}

export async function getPostForViewer(slug: string, viewerId: number | null, viewerCanModerate: boolean) {
  return getRepositories().blog.getPostBySlug(slug, viewerId, viewerCanModerate);
}

export async function listFeed(
  feed: string,
  viewerId: number | null,
  page: number,
  opts: { category?: string; search?: string; kind?: "editorial" | "community" } = {},
): Promise<{ feed: BlogFeed; page: number; result: BlogPostListResult }> {
  const parsedFeed = (BLOG_FEEDS as readonly string[]).includes(feed) ? (feed as BlogFeed) : "latest";
  const pageSafe = Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1;
  const category = opts.category && /^[a-z0-9-]{1,40}$/.test(opts.category) ? opts.category : undefined;
  const search = opts.search ? stripControlChars(opts.search).trim().slice(0, MAX_SEARCH) || undefined : undefined;
  const result = await getRepositories().blog.listFeed({
    feed: parsedFeed,
    viewerId,
    page: pageSafe,
    pageSize: BLOG_PAGE_SIZE,
    category,
    search: search || undefined,
    kind: opts.kind,
  });
  return { feed: parsedFeed, page: pageSafe, result };
}

/** Published editorial (newsroom) articles, optionally filtered — the media rail of /blog. */
export async function listEditorialArticles(opts: { category?: string; search?: string; page?: number; pageSize?: number } = {}) {
  const { result } = await listFeed("latest", null, opts.page ?? 1, {
    category: opts.category,
    search: opts.search,
    kind: "editorial",
  });
  return result;
}

/**
 * Related published posts for an article page: same category first, then
 * shared tags. Falls back to the newest published posts when nothing matches.
 */
export async function listRelatedPosts(post: BlogPostDetail, limit = 3): Promise<BlogPostSummary[]> {
  const repos = getRepositories();
  const byCategory = post.category
    ? await repos.blog.listFeed({ feed: "latest", viewerId: null, page: 1, pageSize: 12, category: post.category })
    : null;
  const picked: BlogPostSummary[] = [];
  const seen = new Set<string>([post.id]);
  const take = (items: BlogPostSummary[]) => {
    for (const item of items) {
      if (picked.length >= limit) return;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      picked.push(item);
    }
  };
  if (byCategory) take(byCategory.items);
  if (picked.length < limit) {
    const latest = await repos.blog.listFeed({ feed: "latest", viewerId: null, page: 1, pageSize: 12 });
    take(latest.items);
  }
  return picked;
}

export async function listOwnPosts() {
  const account = await requireAccount();
  return getRepositories().blog.listOwnPosts(account.id);
}

/* staff transitions — permission-checked here */

export async function publishPost(actor: AuthorizedAdmin, postId: string) {
  assertBlogPermission(actor, "admin:blog:review");
  const result = await getRepositories().blog.staffTransition({ actorId: actor.userId, postId, to: "published" });
  return mapTransition(result);
}

export async function rejectPostToDraft(actor: AuthorizedAdmin, postId: string, note?: string) {
  assertBlogPermission(actor, "admin:blog:review");
  const cleanNote = note ? stripControlChars(note).trim().slice(0, 200) : undefined;
  const result = await getRepositories().blog.staffTransition({ actorId: actor.userId, postId, to: "draft", note: cleanNote });
  return mapTransition(result);
}

export async function hidePost(actor: AuthorizedAdmin, postId: string) {
  assertBlogPermission(actor, "admin:blog:moderate");
  const result = await getRepositories().blog.staffTransition({ actorId: actor.userId, postId, to: "hidden" });
  return mapTransition(result);
}

function mapTransition(result: Awaited<ReturnType<ReturnType<typeof getRepositories>["blog"]["staffTransition"]>>) {
  if (!result.ok) {
    throw new BlogServiceError(
      result.reason === "not_found" ? "not_found" : "invalid",
      result.reason === "not_found" ? "مقاله پیدا نشد." : "این تغییر وضعیت از وضعیت فعلی ممکن نیست.",
    );
  }
  return result.post;
}

export async function getAdminBlogData(actor: AuthorizedAdmin) {
  assertBlogPermission(actor, "admin:blog:view");
  const repos = getRepositories();
  const canReview = can(actor.roles, "admin:blog:review");
  const canModerate = can(actor.roles, "admin:blog:moderate");
  const [stats, reviewQueue, reports] = await Promise.all([
    repos.blog.getAdminStats(),
    canReview ? repos.blog.listReviewQueue(50) : Promise.resolve([] as BlogPostDetail[]),
    canModerate ? repos.blog.listOpenReports({ page: 1, perPage: 50 }) : Promise.resolve({ items: [], total: 0 }),
  ]);
  return { stats, reviewQueue, reports, canReview, canModerate };
}

export async function listAdminPosts(actor: AuthorizedAdmin, input: { search: string; status: string; page: number }) {
  assertBlogPermission(actor, "admin:blog:view");
  const search = stripControlChars(input.search ?? "").trim().slice(0, MAX_SEARCH);
  const status = ["all", "draft", "pending_review", "published", "hidden"].includes(input.status)
    ? (input.status as "all" | "draft" | "pending_review" | "published" | "hidden")
    : "all";
  const page = Number.isInteger(input.page) && input.page >= 1 ? Math.min(input.page, MAX_PAGE) : 1;
  return getRepositories().blog.listAllPosts({ search, status, page, pageSize: 20 });
}

/* ------------------------------ social ------------------------------ */

export async function togglePostLike(postId: string) {
  const account = await requireAccount();
  assertActionRateLimit(account.id);
  const result = await getRepositories().blog.toggleLike({ userId: account.id, postId });
  if ("ok" in result && result.ok === false) {
    throw new BlogServiceError(result.reason === "not_found" ? "not_found" : "invalid",
      result.reason === "not_found" ? "مقاله پیدا نشد." : "فقط مقاله‌های منتشرشده قابل پسندیدن هستند.");
  }
  return result as { liked: boolean; likeCount: number };
}

export async function toggleAuthorFollow(authorUserId: number) {
  const account = await requireAccount();
  assertActionRateLimit(account.id);
  const result = await getRepositories().blog.toggleFollow({ followerId: account.id, followedId: authorUserId });
  if ("ok" in result && result.ok === false) {
    if (result.reason === "self") throw new BlogServiceError("invalid", "نمی‌توانید خودتان را دنبال کنید.");
    throw new BlogServiceError("not_found", "کاربر پیدا نشد.");
  }
  return result as { following: boolean };
}

export async function addComment(input: unknown) {
  const account = await requireAccount();
  assertActionRateLimit(account.id);
  const body = (input ?? {}) as Record<string, unknown>;
  const postId = typeof body.postId === "string" ? body.postId.trim() : "";
  const parentId = typeof body.parentId === "string" && body.parentId.trim() ? body.parentId.trim() : null;
  const text = stripControlChars(typeof body.body === "string" ? body.body : "").trim();
  if (!postId) throw new BlogServiceError("invalid", "شناسه‌ی مقاله معتبر نیست.");
  if (text.length < 2 || text.length > MAX_COMMENT) {
    throw new BlogServiceError("invalid", `کامنت باید بین ۲ تا ${MAX_COMMENT} نویسه باشد.`);
  }
  const result = await getRepositories().blog.addComment({ authorId: account.id, postId, parentId, body: text });
  if (!result.ok) {
    const messages = {
      not_found: "مقاله پیدا نشد.",
      not_published: "فقط روی مقاله‌های منتشرشده می‌توان کامنت گذاشت.",
      parent_mismatch: "کامنت والد معتبر نیست.",
      parent_hidden: "این کامنت حذف شده و قابل پاسخ نیست.",
    } as const;
    throw new BlogServiceError(result.reason === "not_found" ? "not_found" : "invalid", messages[result.reason]);
  }
  return result.comment;
}

export async function listComments(postId: string): Promise<BlogCommentRecord[]> {
  return getRepositories().blog.listComments(postId);
}

/* ------------------------------ reports ------------------------------ */

export async function reportContent(input: unknown) {
  const account = await requireAccount();
  assertActionRateLimit(account.id);
  const body = (input ?? {}) as Record<string, unknown>;
  const targetType = body.targetType === "post" || body.targetType === "comment" ? body.targetType : null;
  const targetId = typeof body.targetId === "string" ? body.targetId.trim() : "";
  const reason = (REPORT_REASONS as readonly string[]).includes(body.reason as string) ? (body.reason as BlogReportReason) : null;
  const details = stripControlChars(typeof body.details === "string" ? body.details : "").trim().slice(0, MAX_DETAILS);
  const isAppeal = body.isAppeal === true;
  if (!targetType || !targetId) throw new BlogServiceError("invalid", "هدف گزارش معتبر نیست.");
  if (!reason) throw new BlogServiceError("invalid", "دلیل گزارش معتبر نیست.");
  const result = await getRepositories().blog.createReport({ reporterId: account.id, targetType, targetId, reason, details, isAppeal });
  if (!result.ok) throw new BlogServiceError("not_found", "محتوای هدف پیدا نشد.");
  return result;
}

export async function resolveReport(actor: AuthorizedAdmin, reportId: string, resolution: BlogReportResolution) {
  assertBlogPermission(actor, "admin:blog:moderate");
  const result = await getRepositories().blog.resolveReport({ actorId: actor.userId, reportId, resolution });
  if (!result.ok) {
    throw new BlogServiceError(
      result.reason === "not_found" ? "not_found" : "invalid",
      result.reason === "not_found" ? "گزارش پیدا نشد." : "این گزارش قبلاً بررسی شده است.",
    );
  }
  return result;
}

/* ------------------------------ notifications ------------------------------ */

export async function listOwnNotifications(limit = 50): Promise<NotificationRecord[]> {
  const account = await requireAccount();
  return getRepositories().blog.listNotifications(account.id, Math.min(Math.max(1, limit), 100));
}

export async function unreadNotificationCount(): Promise<number> {
  const account = await requireAccount();
  return getRepositories().blog.unreadNotificationCount(account.id);
}

export async function markAllNotificationsRead(): Promise<number> {
  const account = await requireAccount();
  return getRepositories().blog.markNotificationsRead(account.id, null);
}

export async function markNotificationsRead(ids: string[]): Promise<number> {
  const account = await requireAccount();
  const clean = ids.filter((id) => typeof id === "string" && id.length > 0 && id.length <= 64).slice(0, 100);
  if (clean.length === 0) return 0;
  return getRepositories().blog.markNotificationsRead(account.id, clean);
}

export type { BlogPostDetail, BlogPostSummary, BlogProfileRecord };
