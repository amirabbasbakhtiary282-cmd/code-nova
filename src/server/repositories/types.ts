// Repository interfaces — the ONLY data contract the app (UI, server actions,
// route handlers, auth) depends on. Swapping SQLite → Prisma/MySQL means
// providing a different implementation of these interfaces; nothing above
// this layer changes. See prisma/README.md for the production switch guide.
import type {
  BookmarkKind,
  LessonBookmarkRecord,
  LessonNoteRecord,
  LessonProgressStatus,
  QuizAnswerResult,
  QuizAttemptRecord,
  QuizType,
} from "@/types";

/** Mirrors the client-side UserProgress shape (src/features/progress/types.ts). */
export interface ProgressSnapshotDTO {
  lessons: Record<
    string,
    {
      courseSlug: string;
      lessonSlug: string;
      /** true only for status === 'completed'. */
      completed: boolean;
      status: LessonProgressStatus;
      completedAt?: string;
      /** Last activity timestamp (start or completion) — drives «ادامه یادگیری». */
      updatedAt: string;
    }
  >;
  exercises: Record<
    string,
    { exerciseSlug: string; completed: true; completedAt: string }
  >;
  learningDays: string[];
  /** Guest → account merge: graded quiz attempts to import (idempotent by clientKey). */
  quizAttempts?: MergedQuizAttemptDTO[];
  notes?: Array<{ courseSlug: string; lessonSlug: string; body: string; updatedAt: string }>;
  bookmarks?: Array<{ courseSlug: string; lessonSlug: string; kind: BookmarkKind; createdAt: string }>;
  updatedAt?: string;
}

/**
 * Quiz attempt crossing the client↔server boundary in both directions:
 * - guest → server (merge): re-graded against the authoritative bank before storing,
 * - server → client (snapshot): authoritative record used for stats/history.
 */
export interface MergedQuizAttemptDTO {
  /** Idempotency key; optional because server snapshots may omit it for legacy rows. */
  clientKey?: string;
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string;
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  answers: QuizAnswerResult[];
  createdAt: string;
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  /** Normalized login username, or NULL when the account logs in by email only. */
  username: string | null;
  passwordHash: string;
  /** NULL = account enabled; a timestamp marks when an admin disabled it. */
  disabledAt: Date | null;
  createdAt: Date;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
}

export interface UserRepository {
  createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    /** Optional normalized username; defaults to null (email-only login). */
    username?: string | null;
  }): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
  /** Lookup by normalized username (callers may pass any casing). */
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(id: number): Promise<UserRecord | null>;
  /**
   * Assigns the username when it is still free (or already owned by this
   * user). Returns false without writing when another account owns it.
   * Used only by the server-side env provisioning of the Super Admin.
   */
  setUsername(userId: number, username: string): Promise<boolean>;
  /** Replaces the password hash (bcrypt). Never touches any other account data. */
  updatePasswordHash(userId: number, passwordHash: string): Promise<void>;
}

export interface NewQuizAttempt {
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string;
  lessonId?: number | null;
  score: number;
  total: number;
  answers: QuizAnswerResult[];
  clientKey?: string;
  createdAt?: string;
}

export interface ProgressRepository {
  /** Full progress snapshot for a user (empty snapshot when nothing stored). */
  getSnapshot(userId: number): Promise<ProgressSnapshotDTO>;
  /** Marks a lesson as started (no-op if already completed); auto-enrolls. */
  markLessonStarted(userId: number, courseSlug: string, lessonSlug: string, startedAt?: string): Promise<void>;
  /** Marks a lesson complete; auto-enrolls the user in the course. */
  markLessonComplete(userId: number, courseSlug: string, lessonSlug: string, completedAt?: string): Promise<void>;
  /** Records a solved exercise submission; an omitted code preserves any existing submission. */
  markExerciseComplete(userId: number, exerciseSlug: string, code?: string, completedAt?: string): Promise<void>;
  /**
   * Idempotently merges a client snapshot (e.g. a guest's localStorage data)
   * into the DB and returns the resulting authoritative snapshot.
   */
  mergeSnapshot(userId: number, snapshot: ProgressSnapshotDTO): Promise<ProgressSnapshotDTO>;
  /** Append an exercise check result to the reviewable history (never overwrites). */
  recordSubmission(userId: number, input: { exerciseSlug: string; code: string; status: "pass" | "fail" | "saved" }): Promise<void>;
  /** Latest submissions first; scoped to the owning user. */
  listSubmissionHistory(userId: number, filter?: { exerciseSlug?: string; limit?: number }): Promise<SubmissionHistoryRecord[]>;
}

export interface SubmissionHistoryRecord {
  id: number;
  exerciseSlug: string;
  code: string;
  status: string;
  createdAt: string;
}

export interface QuizRepository {
  /** Persist a server-graded attempt. */
  recordAttempt(userId: number, attempt: NewQuizAttempt): Promise<QuizAttemptRecord>;
  /** Attempts for a user, newest first. Always scoped by userId. */
  listAttempts(
    userId: number,
    filter?: { quizType?: QuizType; courseSlug?: string; lessonSlug?: string; limit?: number },
  ): Promise<QuizAttemptRecord[]>;
}

export interface PersonalRepository {
  listNotes(userId: number): Promise<LessonNoteRecord[]>;
  saveNote(userId: number, input: { courseSlug: string; lessonSlug: string; body: string; updatedAt?: string }): Promise<LessonNoteRecord>;
  deleteNote(userId: number, courseSlug: string, lessonSlug: string): Promise<void>;
  listBookmarks(userId: number, kind?: BookmarkKind): Promise<LessonBookmarkRecord[]>;
  /** Toggle semantics: returns the new state (true = now saved). */
  toggleBookmark(userId: number, courseSlug: string, lessonSlug: string, kind: BookmarkKind): Promise<{ active: boolean }>;
}

export interface AuditLogItem {
  id: number;
  actorId: number | null;
  /** Display name of the actor, when the account still exists. Never an email. */
  actorName: string | null;
  action: string;
  /** Parsed JSON meta; null when the stored value is missing or not valid JSON. */
  meta: Record<string, unknown> | null;
  createdAt: Date;
}

export interface AuditLogPage {
  items: AuditLogItem[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface AuditRepository {
  log(userId: number | null, action: string, meta?: Record<string, unknown>): Promise<void>;
  /**
   * Newest-first page of audit entries, optionally limited to an action prefix
   * (e.g. "admin."). Staff-only call site: the security page maps it to
   * admin:security:view. `actionPrefix` must already be validated against
   * ^[a-z0-9._-]{1,64}$ by the caller.
   */
  list(input: { actionPrefix?: string; page: number; perPage: number }): Promise<AuditLogPage>;
}

/**
 * Role lookups for authorization. Roles are read from the database on every
 * admin request (never from the JWT or client input) so revocation is
 * immediate. Returned roles are normalized (lowercase, deduped) by the
 * implementation; the pure policy in src/server/authz/permissions.ts decides
 * what they grant.
 */
export interface RoleRepository {
  /** All roles for a user. Empty array for unknown users — never throws. */
  listRolesForUser(userId: number): Promise<string[]>;
  /**
   * Grants a role idempotently. Server-side callers only (env provisioning of
   * the Super Admin); there is deliberately no client-reachable grant path.
   */
  grantRole(userId: number, role: string): Promise<void>;
}

/**
 * Aggregate, PII-free counts for the admin dashboard (phase 1). Every field
 * is a real COUNT over the existing tables — no estimates, no fake data.
 * Deliberately contains no emails, names, password hashes or per-user rows:
 * the admin panel shows aggregates until a later phase adds justified,
 * audited per-user views.
 */
export interface AdminOverviewStats {
  users: number;
  admins: number;
  mentors: number;
  courses: number;
  publishedCourses: number;
  lessons: number;
  exercises: number;
  enrollments: number;
  completedLessons: number;
  inProgressLessons: number;
  /** Distinct users with any lesson progress. */
  activeLearners: number;
  quizAttempts: number;
  /** Attempts at or above the server pass threshold (60%). */
  passedQuizAttempts: number;
  /** Solved exercises (one row per user per exercise). */
  submissions: number;
  submissionHistory: number;
  notes: number;
  bookmarks: number;
  auditLogs: number;
  newUsers7d: number;
  newUsers30d: number;
}

export interface AdminRepository {
  /** Real aggregate counts over the current database state. */
  getOverviewStats(): Promise<AdminOverviewStats>;
  /** Sparse 14-day series + top courses by enrollment. Aggregates only, no PII. */
  getReportsSnapshot(): Promise<AdminReportsSnapshot>;
}

/** Filters accepted by the admin user list. Already validated by the service layer. */
/** Sort orders the admin list supports. Anything else is rejected before the query. */
export type AdminUserSort = "newest" | "oldest" | "name" | "email";

/** Status filter for the admin user list. `all` applies no predicate. */
export type AdminUserStatusFilter = "all" | "enabled" | "disabled";

export interface AdminUserListQuery {
  /** Presentation order. Each value maps to a fixed ORDER BY in the repository. */
  sort: AdminUserSort;
  /** Matched case-insensitively against name and email; digits also match the id. */
  search: string;
  /** A known role name, or null for any role. */
  role: string | null;
  /** Inclusive lower bound on the membership date (UTC day start), or null. */
  joinedFrom: Date | null;
  /** Exclusive upper bound on the membership date (UTC day end), or null. */
  joinedTo: Date | null;
  /** Enabled/disabled account filter; `all` (default) matches both. */
  status: AdminUserStatusFilter;
  page: number;
  pageSize: number;
}

export interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  roles: string[];
  /** NULL = the account is enabled; a timestamp marks when it was disabled. */
  disabledAt: Date | null;
  createdAt: Date;
}

export interface AdminUserListResult {
  items: AdminUserRow[];
  total: number;
}

/**
 * Outcome of an admin mutation. A denial is a normal result (it is also
 * audited), not an exception, so the UI can show a precise message.
 */
export type AdminUserMutationResult =
  | { ok: true; changed: boolean; user: AdminUserRow }
  | { ok: false; reason: "not_found" | "not_assignable" | "self_action" | "last_active_admin" };

/**
 * Admin-only user management. Every write is one transaction that also writes
 * its audit_logs row, and the decision is taken by the pure policy in
 * src/server/authz/user-management.ts. Callers MUST have already authorized
 * the actor (see src/server/services/admin-users.ts); the repository trusts
 * `actorId` only as the audit attribution.
 */
export interface AdminUserRepository {
  listUsers(query: AdminUserListQuery): Promise<AdminUserListResult>;
  getUser(userId: number): Promise<AdminUserRow | null>;
  grantOrRevokeRole(input: { actorId: number; targetId: number; role: string; grant: boolean }): Promise<AdminUserMutationResult>;
  /**
   * Disables (disabled=true) or re-enables (disabled=false) an account by
   * setting/clearing users.disabled_at. Denied to self-actions and to the
   * last enabled administrator; both are audited. An already-disabled account
   * being disabled again (or an already-enabled one re-enabled) is an
   * idempotent no-op with changed=false and writes no audit row.
   */
  setAccountDisabled(input: { actorId: number; targetId: number; disabled: boolean }): Promise<AdminUserMutationResult>;
}

/* ---------- Aggregate reports (admin:reports:view) ---------- */

/** One day's count in a rolling window; sparse — days without rows are absent. */
export interface DailyCount {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  count: number;
}

export interface CourseEnrollmentCount {
  slug: string;
  title: string;
  enrollments: number;
}

/**
 * Sparse raw series for the reports page. The service fills missing days with
 * zero so the UI never renders invented points. PII-free by construction.
 */
export interface AdminReportsSnapshot {
  users: DailyCount[];
  enrollments: DailyCount[];
  completions: DailyCount[];
  topCourses: CourseEnrollmentCount[];
}

/* ---------- Site settings (super_admin write, staff read) ---------- */

export interface SiteSettingRecord {
  key: string;
  /** Raw stored value (JSON-encoded per key, see services/settings.ts). */
  value: string;
  updatedBy: number | null;
  updatedAt: Date;
}

export interface SettingsRepository {
  /** All stored rows (defaults live in the service, not in the DB). */
  listAll(): Promise<SiteSettingRecord[]>;
  /**
   * Applies the given key/value upserts atomically. Returns the keys whose
   * stored value actually changed — an empty array means NO write happened
   * and NO audit row was written (a no-op is not a write).
   */
  applyChanges(actorId: number, entries: Array<{ key: string; value: string }>): Promise<{ changedKeys: string[] }>;
}

/* ---------- Nova Blog & social (Phase 3) ---------- */

export type BlogPostStatus = "draft" | "pending_review" | "published" | "hidden";
export const BLOG_POST_STATUSES: readonly BlogPostStatus[] = ["draft", "pending_review", "published", "hidden"];
export type BlogFeed = "latest" | "popular" | "foryou";
export type BlogReportReason = "spam" | "abuse" | "misinformation" | "copyright" | "appeal" | "other";
export const BLOG_REPORT_REASONS: readonly BlogReportReason[] = ["spam", "abuse", "misinformation", "copyright", "appeal", "other"];
export type BlogReportStatus = "open" | "resolved" | "dismissed";
export type BlogCommentStatus = "visible" | "hidden";

export interface BlogProfileRecord {
  id: string;
  userId: number;
  username: string;
  displayName: string;
  bio: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BlogAuthorSummary {
  username: string;
  displayName: string;
}

export type BlogPostKind = "editorial" | "community";

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  author: BlogAuthorSummary;
  status: BlogPostStatus;
  likeCount: number;
  commentCount: number;
  publishedAt: Date | null;
  createdAt: Date;
  /** Editorial (newsroom-seeded) vs community (user-authored). Always labeled in UI. */
  kind?: BlogPostKind;
  /** Category slug for editorial posts; '' for community posts. */
  category?: string;
  tags?: string[];
  coverImage?: string;
  /** Estimated reading time in minutes (computed server-side from the body). */
  readingMinutes?: number;
}

export interface BlogPostDetail extends BlogPostSummary {
  authorId: number;
  bodyMarkdown: string;
  updatedAt: Date;
  /** Verified sources for editorial articles (never rendered for community posts unless set). */
  sources?: Array<{ label: string; url: string }>;
  videoUrl?: string;
}

export interface BlogPostListQuery {
  feed: BlogFeed;
  /** The signed-in viewer, if any — drives the for-you feed. */
  viewerId: number | null;
  page: number;
  pageSize: number;
  /** Restrict to one editorial category slug ('' / undefined = all). */
  category?: string;
  /** Optional free-text search over title/excerpt/body/category/tags (escaped LIKE). */
  search?: string;
  /** Restrict to editorial or community posts. */
  kind?: BlogPostKind;
}

export interface BlogPostListResult {
  items: BlogPostSummary[];
  total: number;
}

export interface BlogAuthorPage {
  profile: BlogProfileRecord;
  followerCount: number;
  followingCount: number;
  /** Whether the viewer follows this author; false for guests/self handled by caller. */
  viewerFollows: boolean;
  posts: BlogPostListResult;
}

export interface BlogCommentRecord {
  id: string;
  postId: string;
  authorId: number;
  author: BlogAuthorSummary;
  parentId: string | null;
  body: string;
  status: BlogCommentStatus;
  createdAt: Date;
}

export interface NewBlogPostInput {
  title: string;
  excerpt: string;
  bodyMarkdown: string;
}

export interface BlogPostPatch {
  title?: string;
  excerpt?: string;
  bodyMarkdown?: string;
}

export type BlogPostMutationResult =
  | { ok: true; post: BlogPostDetail }
  | { ok: false; reason: "not_found" | "not_editable" };

export type BlogTransitionResult =
  | { ok: true; changed: boolean; post: BlogPostDetail }
  | { ok: false; reason: "not_found" | "invalid_transition" };

export interface BlogReportRecord {
  id: string;
  /** Display name of the reporter (never the email); null when the account was deleted. */
  reporterName: string | null;
  targetType: "post" | "comment";
  targetId: string;
  /** Best-effort human label for the target (post title / comment excerpt). */
  targetTitle: string | null;
  /** For post targets, the public slug (for deep links); null for comments/missing posts. */
  targetSlug: string | null;
  reason: BlogReportReason;
  details: string;
  isAppeal: boolean;
  status: BlogReportStatus;
  createdAt: Date;
}

export type BlogReportResolution = "hide_target" | "dismiss";

export interface NotificationRecord {
  id: string;
  category: string;
  kind: string;
  title: string;
  href: string | null;
  actorName: string | null;
  readAt: Date | null;
  createdAt: Date;
}

/**
 * Nova Blog & social features (Phase 3). Posts are authored by signed-in
 * users, go through review (draft → pending_review → published | hidden), and
 * are the only content the public feeds render. Every personal action
 * (like, follow, comment, report) enforces the account-exists rule; writes
 * that warrant an audit trail (review/publish/reject/hide, report
 * resolution) write audit_logs in the same transaction.
 *
 * Likes and comment counts are denormalized on the post row and maintained
 * inside the same transaction as the like/comment write, so they can never
 * drift from the underlying rows. Reports reference both posts and comments
 * polymorphically and are resolved by staff only.
 */
export interface BlogRepository {
  /* profiles */
  getProfileByUserId(userId: number): Promise<BlogProfileRecord | null>;
  getProfileByUsername(username: string): Promise<BlogProfileRecord | null>;
  /** Creates or updates the caller's profile. Throws on username unique violation. */
  upsertOwnProfile(input: { userId: number; username: string; displayName: string; bio: string }): Promise<BlogProfileRecord>;
  countFollowers(userId: number): Promise<number>;
  countFollowing(userId: number): Promise<number>;

  /* posts */
  createDraft(authorId: number, input: NewBlogPostInput): Promise<BlogPostDetail>;
  updateOwnPost(input: { authorId: number; postId: string; patch: BlogPostPatch }): Promise<BlogPostMutationResult>;
  /** Public read: any status for the author/staff; published-only for everyone else. */
  getPostBySlug(slug: string, viewerId: number | null, viewerCanModerate: boolean): Promise<BlogPostDetail | null>;
  getPostById(postId: string): Promise<BlogPostDetail | null>;
  listFeed(query: BlogPostListQuery): Promise<BlogPostListResult>;
  listAuthorPosts(input: { username: string; viewerId: number | null; viewerCanModerate: boolean; page: number; pageSize: number }): Promise<BlogPostListResult | null>;
  listOwnPosts(authorId: number): Promise<BlogPostSummary[]>;
  /** draft → pending_review (author). Idempotent when already pending_review. */
  submitForReview(input: { authorId: number; postId: string }): Promise<BlogTransitionResult>;
  /** staff transition: pending_review → published (approve) | draft (reject) | any → hidden. */
  staffTransition(input: { actorId: number; postId: string; to: "published" | "draft" | "hidden"; note?: string }): Promise<BlogTransitionResult>;
  /** Review queue: pending_review posts, oldest first (fair FIFO). */
  listReviewQueue(limit: number): Promise<BlogPostDetail[]>;
  /** Admin list: every status, search by title, paginated, newest first. */
  listAllPosts(input: { search: string; status: BlogPostStatus | "all"; page: number; pageSize: number }): Promise<BlogPostListResult>;
  /** Real aggregate counts for the admin blog page. */
  getAdminStats(): Promise<{ draft: number; pendingReview: number; published: number; hidden: number; openReports: number }>;

  /* social */
  toggleLike(input: { userId: number; postId: string }): Promise<{ liked: boolean; likeCount: number } | { ok: false; reason: "not_found" | "not_published" }>;
  isLikedBy(postId: string, userId: number): Promise<boolean>;
  toggleFollow(input: { followerId: number; followedId: number }): Promise<{ following: boolean } | { ok: false; reason: "self" | "not_found" }>;
  isFollowing(followerId: number, followedId: number): Promise<boolean>;

  /* comments */
  listComments(postId: string): Promise<BlogCommentRecord[]>;
  addComment(input: { authorId: number; postId: string; parentId: string | null; body: string }): Promise<
    | { ok: true; comment: BlogCommentRecord }
    | { ok: false; reason: "not_found" | "not_published" | "parent_mismatch" | "parent_hidden" }
  >;

  /* reports */
  createReport(input: { reporterId: number; targetType: "post" | "comment"; targetId: string; reason: BlogReportReason; details: string; isAppeal: boolean }): Promise<{ ok: true; reportId: string } | { ok: false; reason: "not_found" }>;
  listOpenReports(input: { page: number; perPage: number }): Promise<{ items: BlogReportRecord[]; total: number }>;
  resolveReport(input: { actorId: number; reportId: string; resolution: BlogReportResolution }): Promise<
    | { ok: true; targetType: "post" | "comment" | null }
    | { ok: false; reason: "not_found" | "already_resolved" }
  >;

  /* notifications */
  listNotifications(userId: number, limit: number): Promise<NotificationRecord[]>;
  unreadNotificationCount(userId: number): Promise<number>;
  markNotificationsRead(userId: number, ids: string[] | null): Promise<number>;
}


/* ---------- Learning intelligence & global search (Phase 4) ---------- */

export type { LearningLevel } from "@/lib/learning-shared";
import type { LearningLevel } from "@/lib/learning-shared";
export type OnboardingState = "pending" | "completed" | "skipped";

/**
 * Private, per-account learning profile created by the (skippable) onboarding
 * flow. Never exposed to staff surfaces or other users. `confirmedLevel` is
 * the level of record; `placementLevel` is only the deterministic suggestion.
 */
export interface LearningProfileRecord {
  userId: number;
  selfLevel: string; // 'unknown' | LearningLevel
  placementLevel: LearningLevel | null;
  confirmedLevel: LearningLevel;
  goals: string[];
  interests: string[];
  weeklyMinutes: number | null;
  activePath: string | null;
  skippedCourseSlugs: string[];
  onboardingState: OnboardingState;
  onboardingCompletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LearningProfileInput {
  selfLevel: string;
  placementLevel: LearningLevel | null;
  confirmedLevel: LearningLevel;
  goals: string[];
  interests: string[];
  weeklyMinutes: number | null;
  activePath: string | null;
}

export interface NotificationPreferenceRecord {
  category: string;
  inAppEnabled: boolean;
  pushEnabled: boolean;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: Date;
}

/**
 * Learning intelligence (Phase 4). Like the blog repository, every read is
 * scoped to the owning user — there is deliberately NO staff/admin surface
 * here: learning profiles are private. Writes are single transactions.
 */
export interface LearningRepository {
  getLearningProfile(userId: number): Promise<LearningProfileRecord | null>;
  upsertLearningProfile(userId: number, input: LearningProfileInput): Promise<LearningProfileRecord>;
  /** Replaces the skip set («این را بلدم»); inserts the profile row when missing. Returns the sanitized set. */
  setSkippedCourses(userId: number, slugs: string[]): Promise<string[]>;
  /** Marks onboarding skipped; inserts the row when missing. */
  skipOnboarding(userId: number): Promise<void>;
  /** Updates ONLY active_path (insert-if-missing); null = automatic suggestion. */
  setActivePath(userId: number, activePath: string | null): Promise<void>;
  deleteLearningProfile(userId: number): Promise<boolean>;
  /** Completed lesson counts per course slug, for path progress assembly. */
  getCompletedLessonsByCourse(userId: number): Promise<Array<{ courseSlug: string; completed: number }>>;
  listNotificationPreferences(userId: number): Promise<NotificationPreferenceRecord[]>;
  /** Per-category in-app/push toggles. The "security" category is not storable (throws). */
  setNotificationPreference(userId: number, category: string, patch: { inAppEnabled?: boolean; pushEnabled?: boolean }): Promise<NotificationPreferenceRecord>;
  upsertPushSubscription(input: { userId: number; endpoint: string; p256dh: string; auth: string; userAgent?: string | null }): Promise<void>;
  removePushSubscription(userId: number, endpoint: string): Promise<boolean>;
  listPushSubscriptions(userId: number): Promise<PushSubscriptionRecord[]>;
}

export type SearchResultType = "course" | "lesson" | "exercise" | "path" | "project" | "post" | "user";

export interface SearchHit {
  type: SearchResultType;
  title: string;
  subtitle: string | null;
  url: string;
  /** Rank score (higher is better); only comparable within the same query. */
  score: number;
}

export interface SearchGroup {
  type: SearchResultType;
  /** Total matches in the database (before the limit). */
  total: number;
  hits: SearchHit[];
}

/**
 * Global search, PostgreSQL FTS only (the SQLite rollback driver reports
 * unsupported). Only published, public entities are searchable.
 */
export interface SearchRepository {
  searchGroup(input: { query: string; type: SearchResultType; limit: number }): Promise<SearchGroup>;
}

/* ---------- Projects, portfolio & certificates (Phase D) ---------- */

export type ProjectStatus = "draft" | "in_progress" | "completed";
export type ProjectVisibility = "private" | "public";

export interface ProjectMilestoneRecord {
  id: number;
  projectId: number;
  title: string;
  done: boolean;
  sortOrder: number;
}

export interface ProjectRecord {
  id: number;
  userId: number;
  title: string;
  description: string;
  technologies: string[];
  status: ProjectStatus;
  courseSlug: string | null;
  repoUrl: string | null;
  visibility: ProjectVisibility;
  milestones: ProjectMilestoneRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface NewProjectInput {
  title: string;
  description?: string;
  technologies?: string[];
  status?: ProjectStatus;
  courseSlug?: string | null;
  repoUrl?: string | null;
  visibility?: ProjectVisibility;
}

export interface ProjectPatch {
  title?: string;
  description?: string;
  technologies?: string[];
  status?: ProjectStatus;
  courseSlug?: string | null;
  repoUrl?: string | null;
  visibility?: ProjectVisibility;
}

/**
 * Learner projects. Every method is scoped to the owning user; there is no
 * staff surface — a public project is visible only because its owner chose
 * `visibility='public'`, and still only through `getPublicProject`.
 */
export interface ProjectRepository {
  createProject(userId: number, input: NewProjectInput): Promise<ProjectRecord>;
  /** Owner-scoped update; throws RepositoryNotFoundError when not owned. */
  updateProject(userId: number, projectId: number, patch: ProjectPatch): Promise<ProjectRecord>;
  deleteProject(userId: number, projectId: number): Promise<boolean>;
  getOwnProject(userId: number, projectId: number): Promise<ProjectRecord | null>;
  listOwnProjects(userId: number, limit?: number): Promise<ProjectRecord[]>;
  /** Public portfolio read: only visibility='public' rows, owner name included. */
  getPublicProject(projectId: number): Promise<(ProjectRecord & { ownerName: string }) | null>;
  listPublicProjects(limit?: number): Promise<Array<ProjectRecord & { ownerName: string }>>;
  addMilestone(userId: number, projectId: number, title: string): Promise<ProjectMilestoneRecord>;
  setMilestoneDone(userId: number, milestoneId: number, done: boolean): Promise<ProjectMilestoneRecord>;
  deleteMilestone(userId: number, milestoneId: number): Promise<boolean>;
}

export interface CertificateRecord {
  id: number;
  userId: number;
  courseSlug: string;
  code: string;
  revokedAt: Date | null;
  issuedAt: Date;
}

export interface CertificateWithOwner extends CertificateRecord {
  /** Display name of the graduate; never an email. */
  learnerName: string;
}

/**
 * Course certificates. Issuance eligibility is enforced by the service
 * (real course completion); the repository only stores/reads rows and the
 * unique (user, course) index makes issuance idempotent.
 */
export interface CertificateRepository {
  /** Idempotent per (userId, courseSlug): returns the existing row when present. */
  issueCertificate(userId: number, courseSlug: string, code: string): Promise<CertificateRecord>;
  getByUserAndCourse(userId: number, courseSlug: string): Promise<CertificateRecord | null>;
  listForUser(userId: number): Promise<CertificateRecord[]>;
  /** Public verification lookup by unguessable code. Includes learner name only. */
  verifyByCode(code: string): Promise<CertificateWithOwner | null>;
  revokeCertificate(id: number): Promise<boolean>;
}

/* ------------------------------ NovaVerse ------------------------------ */

/**
 * XP ledger sources. Only these strings are ever written, and each
 * (user, source, sourceKey) triple is unique in the database — that is the
 * core anti-double-award guarantee.
 */
export type NovaVerseXpSource =
  | "lesson"
  | "exercise"
  | "quiz"
  | "course"
  | "boss_step"
  | "boss"
  | "quest"
  | "duel"
  | "season";

export interface NovaVerseProfileRecord {
  userId: number;
  xpTotal: number;
  coins: number;
  seasonId: string;
  shareProfile: boolean;
  equippedTitle: string | null;
  equippedFrame: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NovaVerseXpEventInput {
  source: NovaVerseXpSource;
  /** Stable, verified identity of the activity (lesson/exercise/quiz key). */
  sourceKey: string;
  xp: number;
  coins: number;
  skillKey?: string | null;
  skillXp?: number;
  createdAt?: Date;
}

export interface NovaVerseXpEventRecord {
  id: number;
  source: string;
  sourceKey: string;
  xp: number;
  coins: number;
  skillKey: string | null;
  skillXp: number;
  createdAt: Date;
}

export interface NovaVerseAwardResult {
  /** XP actually written (0 when everything was a duplicate or the cap hit). */
  awardedXp: number;
  awardedCoins: number;
  /** Number of newly inserted ledger rows. */
  newEvents: number;
  /** True when the daily ceiling reduced the reward. */
  clampedByCap: boolean;
  xpTotal: number;
  coins: number;
}

export interface NovaVerseClaimRecord {
  questKey: string;
  periodKey: string;
  xpAwarded: number;
  coinsAwarded: number;
  claimedAt: Date;
}

export interface NovaVerseInventoryRecord {
  itemKey: string;
  source: string;
  acquiredAt: Date;
}

export interface NovaVerseSkillRecord {
  skillKey: string;
  xp: number;
}

export interface NovaVerseLeagueEntryRecord {
  userId: number;
  weekKey: string;
  cohortKey: string;
  tier: string;
  joinedAt: Date;
}

export interface NovaVerseStandingRow {
  userId: number;
  name: string;
  weeklyXp: number;
  xpTotal: number;
  shareProfile: boolean;
  joinedAt: Date;
}

export interface NovaVerseSquadRecord {
  id: number;
  name: string;
  code: string;
  ownerId: number;
  createdAt: Date;
}

export interface NovaVerseSquadMemberRow {
  userId: number;
  name: string;
  role: string;
  joinedAt: Date;
  weeklyXp: number;
}

export interface NovaVerseFriendRow {
  userId: number;
  name: string;
  since: Date;
}

export interface NovaVerseFriendRequestRow {
  requesterId: number;
  name: string;
  createdAt: Date;
}

export interface NovaVerseDuelRecord {
  id: number;
  challengerId: number;
  opponentId: number;
  exerciseSlug: string;
  status: string;
  deadline: Date;
  challengerPassedAt: Date | null;
  opponentPassedAt: Date | null;
  winnerId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NovaVerseBossStepRecord {
  bossKey: string;
  stepKey: string;
  createdAt: Date;
}

export interface NovaVerseSourceCount {
  source: string;
  count: number;
  xp: number;
}

export type NovaVerseJoinSquadResult =
  | { ok: true; squadId: number }
  | { ok: false; reason: "code_taken" | "already_member" | "full" | "not_found" };

export interface NovaVerseRepository {
  /** Creates the profile row on first use (idempotent) and returns it. */
  ensureProfile(userId: number, seasonId: string): Promise<NovaVerseProfileRecord>;
  getProfile(userId: number): Promise<NovaVerseProfileRecord | null>;
  updateProfileSettings(
    userId: number,
    patch: {
      shareProfile?: boolean;
      equippedTitle?: string | null;
      equippedFrame?: string | null;
      seasonId?: string;
    },
  ): Promise<NovaVerseProfileRecord | null>;

  /**
   * Atomically appends ledger events, ignoring duplicates and enforcing the
   * per-day XP/coin ceiling. This is the ONLY write path for XP.
   */
  awardXp(
    userId: number,
    events: NovaVerseXpEventInput[],
    limits: { dayStart: Date; maxXp: number; maxCoins: number },
  ): Promise<NovaVerseAwardResult>;

  /** Lifetime XP + coins straight from the ledger (audit-friendly). */
  getXpTotals(userId: number): Promise<{ xp: number; coins: number }>;
  sumXpInRange(userId: number, start: Date, end: Date | null): Promise<{ xp: number; coins: number }>;
  listXpEvents(userId: number, start: Date, end: Date | null, limit?: number): Promise<NovaVerseXpEventRecord[]>;
  /** COUNT(*) + SUM(xp) grouped by source inside a range (quest progress). */
  aggregateBySource(userId: number, start: Date, end: Date | null): Promise<NovaVerseSourceCount[]>;

  listClaims(userId: number): Promise<NovaVerseClaimRecord[]>;
  /** Inserts the claim; false when this period was already claimed. */
  claimQuest(
    userId: number,
    input: { questKey: string; periodKey: string; xp: number; coins: number },
  ): Promise<boolean>;

  listUnlockedAchievements(userId: number): Promise<string[]>;
  /** Inserts the unlock; false when it was already unlocked. */
  unlockAchievement(userId: number, key: string): Promise<boolean>;

  /**
   * Atomic cosmetic purchase: deducts coins only when the balance covers the
   * price and grants the item exactly once. If the item turns out to be owned
   * already, the coins are refunded inside the same transaction.
   */
  purchaseItem(
    userId: number,
    itemKey: string,
    price: number,
    source: string,
  ): Promise<"purchased" | "owned" | "insufficient">;

  listInventory(userId: number): Promise<NovaVerseInventoryRecord[]>;
  /** Grants an item; false when the user already owns it. */
  grantItem(userId: number, itemKey: string, source: string): Promise<boolean>;

  listSkills(userId: number): Promise<NovaVerseSkillRecord[]>;

  getLeagueEntry(userId: number, weekKey: string): Promise<NovaVerseLeagueEntryRecord | null>;
  /** Every cohort of one week matching `prefix`, with its member count. */
  listLeagueCohorts(weekKey: string, prefix: string): Promise<Array<{ cohortKey: string; size: number }>>;
  joinLeague(input: {
    userId: number;
    weekKey: string;
    cohortKey: string;
    tier: string;
  }): Promise<NovaVerseLeagueEntryRecord>;
  listLeagueStandings(cohortKey: string, start: Date, end: Date): Promise<NovaVerseStandingRow[]>;
  /**
   * Opt-in public leaderboard: only players whose profile has
   * `share_profile = true` ever appear here.
   */
  listPublicLeaderboard(start: Date, end: Date, limit: number): Promise<NovaVerseStandingRow[]>;

  findSquadByCode(code: string): Promise<NovaVerseSquadRecord | null>;
  getSquadForUser(userId: number): Promise<NovaVerseSquadRecord | null>;
  listSquadMembers(squadId: number, start: Date, end: Date): Promise<NovaVerseSquadMemberRow[]>;
  createSquad(input: { ownerId: number; name: string; code: string }): Promise<NovaVerseJoinSquadResult>;
  joinSquad(input: { squadId: number; userId: number; maxSize: number }): Promise<NovaVerseJoinSquadResult>;
  leaveSquad(userId: number): Promise<boolean>;
  /** Removes an empty/abandoned squad row (owner left). */
  deleteSquad(squadId: number): Promise<void>;
  countSquadMembers(squadId: number): Promise<number>;

  createFriendRequest(requesterId: number, addresseeId: number): Promise<"created" | "existing" | "blocked" | "accepted">;
  respondFriendRequest(addresseeId: number, requesterId: number, accept: boolean): Promise<boolean>;
  listFriends(userId: number): Promise<NovaVerseFriendRow[]>;
  listIncomingFriendRequests(userId: number): Promise<NovaVerseFriendRequestRow[]>;
  areFriends(first: number, second: number): Promise<boolean>;
  removeFriend(first: number, second: number): Promise<void>;
  blockUser(userId: number, blockedUserId: number): Promise<void>;
  unblockUser(userId: number, blockedUserId: number): Promise<void>;
  listBlocked(userId: number): Promise<Array<{ userId: number; name: string }>>;
  isBlocked(first: number, second: number): Promise<boolean>;
  /** Exact-match lookup by username or email (never a fuzzy user directory). */
  findUserByIdentifier(identifier: string): Promise<{ id: number; name: string } | null>;

  createDuel(input: {
    challengerId: number;
    opponentId: number;
    exerciseSlug: string;
    deadline: Date;
  }): Promise<NovaVerseDuelRecord>;
  getDuel(id: number): Promise<NovaVerseDuelRecord | null>;
  listDuels(userId: number, limit?: number): Promise<NovaVerseDuelRecord[]>;
  updateDuel(
    id: number,
    patch: {
      status?: string;
      challengerPassedAt?: Date | null;
      opponentPassedAt?: Date | null;
      winnerId?: number | null;
    },
  ): Promise<void>;
  countOpenDuels(userId: number): Promise<number>;

  listBossSteps(userId: number): Promise<NovaVerseBossStepRecord[]>;
  /** Records a verified boss step; false when it was already recorded. */
  recordBossStep(userId: number, bossKey: string, stepKey: string): Promise<boolean>;

  createReport(input: {
    reporterId: number;
    targetUserId: number;
    reason: string;
    details: string;
  }): Promise<void>;
}

export interface AppRepositories {
  users: UserRepository;
  progress: ProgressRepository;
  quiz: QuizRepository;
  personal: PersonalRepository;
  audit: AuditRepository;
  roles: RoleRepository;
  admin: AdminRepository;
  adminUsers: AdminUserRepository;
  adminCourses: AdminCourseRepository;
  adminContent: AdminContentRepository;
  settings: SettingsRepository;
  blog: BlogRepository;
  learning: LearningRepository;
  search: SearchRepository;
  projects: ProjectRepository;
  certificates: CertificateRepository;
  novaverse: NovaVerseRepository;
}

/* ---------- Admin course management (Phase 1, Stage "courses") ---------- */

/**
 * Course row for the admin courses module. Counts are real: `lessonCount`
 * is the value stored on the row (content-derived at seed time) while
 * `lessonCountActual` / `exerciseCount` are live COUNT(*) over the DB.
 */
export interface AdminCourseRow {
  slug: string;
  title: string;
  description: string;
  language: string;
  level: string;
  published: boolean;
  order: number;
  /** Value stored on the courses row (content file derived when seeded). */
  lessonCount: number;
  /** Live COUNT(lessons) for this course — can drift from lessonCount. */
  lessonCountActual: number;
  exerciseCount: number;
  durationMinutes: number;
  runnerAvailability: string;
  prerequisiteCourseSlugs: string[];
  nextCourseSlug: string | null;
  /** Parsed final-project JSON ({} when the course has none yet). */
  finalProject: unknown;
  createdAt: Date;
}

export type AdminCourseSort = "order" | "newest" | "oldest" | "title";
export type AdminCourseStatusFilter = "all" | "published" | "draft";

export interface AdminCourseListQuery {
  sort: AdminCourseSort;
  search: string;
  status: AdminCourseStatusFilter;
  page: number;
  pageSize: number;
}

export interface AdminCourseListResult {
  items: AdminCourseRow[];
  total: number;
}

/** Per-course engagement aggregates for the detail page. Real COUNT/GROUP BY. */
export interface AdminCourseDetail extends AdminCourseRow {
  enrollmentCount: number;
  completedLessons: number;
  inProgressLessons: number;
  /** Distinct learners with any lesson progress in this course. */
  activeLearners: number;
  quizAttempts: number;
  passedQuizAttempts: number;
  submissions: number;
}

export type AdminCourseMutationResult =
  | { ok: true; changed: boolean; course: AdminCourseRow }
  | { ok: false; reason: "not_found" | "slug_taken" | "no_neighbor" };

export interface NewCourseDraft {
  slug: string;
  title: string;
  description: string;
  language: string;
  level: string;
  durationMinutes: number;
}

/**
 * Admin course operations. Writes are single transactions that also write
 * their audit_logs row (same pattern as admin user management); the CALLER
 * must already have authorized the actor (see src/server/services/admin-courses.ts).
 */
export interface AdminCourseRepository {
  listCourses(query: AdminCourseListQuery): Promise<AdminCourseListResult>;
  getCourse(slug: string): Promise<AdminCourseDetail | null>;
  /** Published-only projection for the public catalog, ordered by orderIndex. */
  listPublishedCatalog(): Promise<AdminCourseRow[]>;
  setPublished(input: { actorId: number; slug: string; published: boolean }): Promise<AdminCourseMutationResult>;
  /** Moves a course one position; swaps orderIndex with the nearest neighbor. */
  move(input: { actorId: number; slug: string; direction: "up" | "down" }): Promise<AdminCourseMutationResult>;
  /** Creates a minimal unpublished course (no lessons yet); slug must be unique. */
  createDraft(input: { actorId: number } & NewCourseDraft): Promise<AdminCourseMutationResult>;
}

/* ---------- Admin content studio (Phase 1): lessons & exercises ---------- */

/**
 * Content Studio publication lifecycle:
 *   draft → in_review → approved → published
 * Allowed transitions (enforced in the repository, one transaction):
 *   draft → in_review      (author submits for review)
 *   in_review → approved   (reviewer approves)
 *   in_review → draft      (reviewer rejects)
 *   approved → published   (reviewer/manager publishes)
 *   approved → draft       (sent back for revision)
 *   published → draft      (unpublish)
 * Public projections only ever read `published`.
 */
export type ContentStatus = "draft" | "in_review" | "approved" | "published";
export const CONTENT_STATUSES: readonly ContentStatus[] = ["draft", "in_review", "approved", "published"];

export const CONTENT_STATUS_TRANSITIONS: Readonly<Record<ContentStatus, readonly ContentStatus[]>> = {
  draft: ["in_review"],
  in_review: ["approved", "draft"],
  approved: ["published", "draft"],
  published: ["draft"],
};

export interface AdminLessonRow {
  courseSlug: string;
  slug: string;
  title: string;
  orderIndex: number;
  durationMinutes: number;
  status: ContentStatus;
}

export interface LessonCodeExampleDTO {
  language: string;
  code: string;
  caption: string;
  explanation?: string;
  expectedOutput?: string;
  outputPreview?: string;
  previewHtml?: string;
}

export interface AdminLessonDetail extends AdminLessonRow {
  content: string;
  whyItMatters: string;
  prerequisites: string;
  codeExample: LessonCodeExampleDTO;
  secondCodeExample: LessonCodeExampleDTO;
  keyPoints: string[];
  mistakes: Array<{ mistake: string; why: string; fix: string }>;
  stuckHints: string[];
  nextLessonHint: string;
  relatedLessonSlug: string;
  relatedCourseSlug: string | null;
  /** Embedded exercise copies (derived at seed time) — read-only here; edit /admin/exercises entities instead. */
  embeddedExercises: unknown;
  revisionCount: number;
}

/** Allowlisted lesson field updates. Anything else in the form is ignored. */
export interface LessonPatch {
  title?: string;
  orderIndex?: number;
  durationMinutes?: number;
  content?: string;
  whyItMatters?: string;
  prerequisites?: string;
  nextLessonHint?: string;
  relatedLessonSlug?: string;
  relatedCourseSlug?: string | null;
  keyPoints?: string[];
  stuckHints?: string[];
  mistakes?: Array<{ mistake: string; why: string; fix: string }>;
  codeExample?: LessonCodeExampleDTO;
  secondCodeExample?: LessonCodeExampleDTO;
}

export interface AdminLessonListQuery {
  courseSlug: string | null;
  search: string;
  status: "all" | ContentStatus;
  page: number;
  pageSize: number;
}
export interface AdminLessonListResult {
  items: AdminLessonRow[];
  total: number;
}

export type LessonMutationResult =
  | { ok: true; changed: boolean; lesson: AdminLessonDetail }
  | { ok: false; reason: "not_found" | "slug_taken" | "invalid_transition" };

export interface NewLessonDraft {
  courseSlug: string;
  slug: string;
  title: string;
}

export interface AdminExerciseRow {
  slug: string;
  courseSlug: string;
  lessonSlug: string | null;
  title: string;
  language: string;
  level: string;
  difficulty: string;
  runnerAvailable: boolean;
  status: ContentStatus;
}

export interface AdminExerciseDetail extends AdminExerciseRow {
  description: string;
  starterCode: string;
  expectedHint: string;
  hint: string | null;
  steps: string[];
  revisionCount: number;
}

export interface ExercisePatch {
  title?: string;
  description?: string;
  starterCode?: string;
  expectedHint?: string;
  hint?: string | null;
  steps?: string[];
  difficulty?: string;
  runnerAvailable?: boolean;
  language?: string;
  level?: string;
}

export interface AdminExerciseListQuery {
  courseSlug: string | null;
  search: string;
  status: "all" | ContentStatus;
  page: number;
  pageSize: number;
}
export interface AdminExerciseListResult {
  items: AdminExerciseRow[];
  total: number;
}

export type ExerciseMutationResult =
  | { ok: true; changed: boolean; exercise: AdminExerciseDetail }
  | { ok: false; reason: "not_found" | "slug_taken" | "invalid_transition" };

export interface NewExerciseDraft {
  courseSlug: string;
  slug: string;
  title: string;
}

export interface ContentRevisionSummary {
  id: number;
  entityType: "lesson" | "exercise";
  entityKey: string;
  note: string;
  actorId: number | null;
  actorName: string | null;
  createdAt: string;
}

/** Public exercise listing item (matches src/content/courses LessonExerciseItem shape). */
export interface PublicExerciseItem {
  id: string;
  courseSlug: string;
  lessonSlug: string;
  slug: string;
  title: string;
  description: string;
  language: string;
  level: "beginner" | "intermediate";
  runnerAvailable: boolean;
  starterCode: string;
  expectedHint: string;
  steps: string[];
  hint?: string;
  difficulty: "easy" | "challenge";
}

export type RestoreRevisionResult =
  | { ok: true; restoredFrom: number }
  | { ok: false; reason: "not_found" | "entity_mismatch" };

/**
 * Admin content operations. Writes are single transactions that also write
 * their audit_logs row and a content_revisions snapshot (pre-change image);
 * the CALLER must already have authorized the actor.
 */
export interface AdminContentRepository {
  listLessons(query: AdminLessonListQuery): Promise<AdminLessonListResult>;
  getLesson(courseSlug: string, lessonSlug: string): Promise<AdminLessonDetail | null>;
  createLessonDraft(input: { actorId: number } & NewLessonDraft): Promise<LessonMutationResult>;
  updateLesson(input: { actorId: number; courseSlug: string; lessonSlug: string; patch: LessonPatch; note?: string }): Promise<LessonMutationResult>;
  setLessonStatus(input: { actorId: number; courseSlug: string; lessonSlug: string; status: ContentStatus }): Promise<LessonMutationResult>;

  listExercises(query: AdminExerciseListQuery): Promise<AdminExerciseListResult>;
  getExercise(slug: string): Promise<AdminExerciseDetail | null>;
  createExerciseDraft(input: { actorId: number } & NewExerciseDraft): Promise<ExerciseMutationResult>;
  updateExercise(input: { actorId: number; slug: string; patch: ExercisePatch; note?: string }): Promise<ExerciseMutationResult>;
  setExerciseStatus(input: { actorId: number; slug: string; status: ContentStatus }): Promise<ExerciseMutationResult>;

  listRevisions(entityType: "lesson" | "exercise", entityKey: string, limit?: number): Promise<ContentRevisionSummary[]>;
  restoreRevision(input: { actorId: number; revisionId: number }): Promise<RestoreRevisionResult>;

  /** Public projections (published only) for the learner site. */
  getPublicLesson(courseSlug: string, lessonSlug: string): Promise<import("@/types").Lesson | null>;
  listPublicLessons(courseSlug: string): Promise<import("@/types").Lesson[]>;
  listPublicExerciseItems(): Promise<PublicExerciseItem[]>;
}
