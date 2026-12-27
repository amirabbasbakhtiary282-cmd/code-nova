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

export interface AppRepositories {
  users: UserRepository;
  progress: ProgressRepository;
  quiz: QuizRepository;
  personal: PersonalRepository;
  audit: AuditRepository;
}
