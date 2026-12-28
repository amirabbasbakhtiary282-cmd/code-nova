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
  createUser(input: { name: string; email: string; passwordHash: string }): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: number): Promise<UserRecord | null>;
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

export interface AuditRepository {
  log(userId: number | null, action: string, meta?: Record<string, unknown>): Promise<void>;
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

export interface AppRepositories {
  users: UserRepository;
  progress: ProgressRepository;
  quiz: QuizRepository;
  personal: PersonalRepository;
  audit: AuditRepository;
  roles: RoleRepository;
  admin: AdminRepository;
  adminUsers: AdminUserRepository;
}
