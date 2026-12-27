"use server";

// Personal-feature server actions (notes & bookmarks). Guests keep working
// purely against localStorage; logged-in users get scoped server persistence
// mirrored to their per-user local store (see progress-sync.tsx).
import type { Session } from "next-auth";
import { auth } from "@/auth";
import { getRepositories, isRepositoryNotFoundError } from "@/server/repositories";
import { isValidProgressSlug } from "@/server/services/progress-validation";
import type { BookmarkKind, LessonNoteRecord } from "@/types";

const MAX_NOTE_LENGTH = 5000;

function sessionUserId(session: Session | null): number | null {
  const id = Number(session?.user?.id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export interface NoteInput {
  courseSlug: string;
  lessonSlug: string;
  body: string;
}

function sanitizeNoteInput(raw: NoteInput): NoteInput | null {
  if (!raw || typeof raw !== "object") return null;
  const courseSlug = typeof raw.courseSlug === "string" ? raw.courseSlug : "";
  const lessonSlug = typeof raw.lessonSlug === "string" ? raw.lessonSlug : "";
  const body = typeof raw.body === "string" ? raw.body.trim().slice(0, MAX_NOTE_LENGTH) : "";
  if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) return null;
  if (body.length === 0) return null;
  return { courseSlug, lessonSlug, body };
}

function sanitizeKind(kind: unknown): BookmarkKind {
  return kind === "favorite" ? "favorite" : "bookmark";
}

/** Save (upsert) a private note. Returns null for guests / invalid input. */
export async function saveNoteAction(raw: NoteInput): Promise<{ synced: boolean; note?: LessonNoteRecord }> {
  const input = sanitizeNoteInput(raw);
  if (!input) return { synced: false };
  const userId = sessionUserId(await auth());
  if (!userId) return { synced: false };

  try {
    const note = await getRepositories().personal.saveNote(userId, input);
    return { synced: true, note };
  } catch (error) {
    console.error("[personal-actions] saveNote failed:", error);
    return { synced: false };
  }
}

export async function deleteNoteAction(courseSlug: string, lessonSlug: string): Promise<{ synced: boolean }> {
  if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) return { synced: false };
  const userId = sessionUserId(await auth());
  if (!userId) return { synced: false };

  try {
    await getRepositories().personal.deleteNote(userId, courseSlug, lessonSlug);
    return { synced: true };
  } catch (error) {
    console.error("[personal-actions] deleteNote failed:", error);
    return { synced: false };
  }
}

export async function toggleBookmarkAction(
  courseSlug: string,
  lessonSlug: string,
  kind: unknown,
): Promise<{ synced: boolean; active?: boolean }> {
  if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) return { synced: false };
  const userId = sessionUserId(await auth());
  if (!userId) return { synced: false };

  try {
    const result = await getRepositories().personal.toggleBookmark(userId, courseSlug, lessonSlug, sanitizeKind(kind));
    return { synced: true, active: result.active };
  } catch (error) {
    console.error("[personal-actions] toggleBookmark failed:", error);
    return { synced: false };
  }
}

/** Latest submissions for the logged-in user (cross-user data never returned). */
export async function listMySubmissionHistory(exerciseSlug?: string, limit?: number) {
  const userId = sessionUserId(await auth());
  if (!userId) return [];

  const safeFilter: { exerciseSlug?: string; limit?: number } = {};
  if (typeof exerciseSlug === "string" && isValidProgressSlug(exerciseSlug, 190)) safeFilter.exerciseSlug = exerciseSlug;
  if (typeof limit === "number" && Number.isFinite(limit)) safeFilter.limit = Math.min(Math.max(Math.trunc(limit), 1), 50);

  return getRepositories().progress.listSubmissionHistory(userId, safeFilter);
}

const MAX_SUBMISSION_CODE = 100_000;
const SUBMISSION_STATUSES = new Set(["pass", "fail", "saved"]);

/**
 * Record an exercise check result. For `status: "pass"` the server re-runs the
 * same deterministic check as the lab — client-claimed passes that fail the
 * re-check are downgraded to "saved", never trusted.
 */
export async function recordSubmissionAction(raw: {
  exerciseSlug: string;
  code: string;
  status: string;
}): Promise<{ synced: boolean }> {
  if (!raw || typeof raw !== "object") return { synced: false };
  const exerciseSlug = typeof raw.exerciseSlug === "string" ? raw.exerciseSlug : "";
  const code = typeof raw.code === "string" ? raw.code.slice(0, MAX_SUBMISSION_CODE) : "";
  const status = typeof raw.status === "string" ? raw.status : "saved";
  if (!isValidProgressSlug(exerciseSlug, 190)) return { synced: false };
  if (!SUBMISSION_STATUSES.has(status)) return { synced: false };

  const userId = sessionUserId(await auth());
  if (!userId) return { synced: false };

  let storedStatus = status as "pass" | "fail" | "saved";
  if (storedStatus === "pass") {
    const { checkExerciseSubmission } = await import("@/server/services/exercise-validation");
    if (!checkExerciseSubmission(exerciseSlug, code).ok) storedStatus = "saved";
  }

  try {
    await getRepositories().progress.recordSubmission(userId, { exerciseSlug, code, status: storedStatus });
    return { synced: true };
  } catch (error) {
    if (isRepositoryNotFoundError(error)) return { synced: false };
    console.error("[personal-actions] recordSubmission failed:", error);
    return { synced: false };
  }
}
