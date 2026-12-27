import type {
  CourseProgress,
  LessonProgress,
  StoredLessonBookmark,
  StoredLessonNote,
  StoredQuizAttempt,
  UserProgress,
} from "@/features/progress/types";
import type { BookmarkKind } from "@/types";

/**
 * The original key remains the anonymous/guest store so existing browser
 * progress can be migrated after login. Authenticated progress is isolated by
 * user id, preventing one account's local data from being merged into another.
 */
const STORAGE_KEY = "codenova:progress:v1";
const PROGRESS_EVENT = "codenova:progress-updated";

const defaultProgress: UserProgress = {
  lessons: {},
  exercises: {},
  learningDays: [],
};

interface SnapshotCacheEntry {
  raw: string | null;
  snapshot: UserProgress;
}

const snapshotCache = new Map<string, SnapshotCacheEntry>();

function isBrowser() {
  return typeof window !== "undefined";
}

function storageKey(userId?: string | null) {
  return userId ? `${STORAGE_KEY}:user:${encodeURIComponent(userId)}` : STORAGE_KEY;
}

// Local-day helper lives in @/lib/dates (shared with the server data layer);
// re-exported here so existing client imports keep working.
import { localDayISO } from "@/lib/dates";
export { localDayISO };

export function getEmptyProgress(): UserProgress {
  return defaultProgress;
}

function earliestTimestamp(first?: string, second?: string): string | undefined {
  const firstMs = first ? Date.parse(first) : Number.NaN;
  const secondMs = second ? Date.parse(second) : Number.NaN;
  if (Number.isFinite(firstMs) && Number.isFinite(secondMs)) return firstMs <= secondMs ? first : second;
  if (Number.isFinite(firstMs)) return first;
  if (Number.isFinite(secondMs)) return second;
  return first ?? second;
}

function emitProgressChange(key: string) {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: key }));
}

function sanitizeProgress(raw: unknown): UserProgress {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const lessons = obj.lessons && typeof obj.lessons === "object" ? (obj.lessons as Record<string, LessonProgress>) : {};
  const exercises =
    obj.exercises && typeof obj.exercises === "object" ? (obj.exercises as UserProgress["exercises"]) : {};

  const learningDays = Array.isArray(obj.learningDays)
    ? obj.learningDays.filter((item): item is string => typeof item === "string")
    : [];

  const quizAttempts = sanitizeQuizAttempts(obj.quizAttempts);
  const notes = sanitizeNotes(obj.notes);
  const bookmarks = sanitizeBookmarks(obj.bookmarks);

  const updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : undefined;

  return {
    lessons,
    exercises,
    learningDays,
    ...(quizAttempts ? { quizAttempts } : {}),
    ...(notes ? { notes } : {}),
    ...(bookmarks ? { bookmarks } : {}),
    updatedAt,
  };
}

const MAX_LOCAL_ATTEMPTS = 500;
const MAX_LOCAL_NOTES = 200;
const MAX_LOCAL_BOOKMARKS = 300;
const MAX_NOTE_BODY = 5000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeQuizAttempts(raw: unknown): StoredQuizAttempt[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const attempts: StoredQuizAttempt[] = [];
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const quizType = entry.quizType === "course" ? "course" : entry.quizType === "lesson" ? "lesson" : null;
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    if (!quizType || !courseSlug) continue;
    const lessonSlug = typeof entry.lessonSlug === "string" && entry.lessonSlug ? entry.lessonSlug : undefined;
    const createdAt = typeof entry.createdAt === "string" ? entry.createdAt : "";
    if (!createdAt) continue;
    const score = Number(entry.score);
    const total = Number(entry.total);
    const percent = Number(entry.percent);
    if (!Number.isFinite(score) || !Number.isFinite(total) || total <= 0) continue;
    const answers = Array.isArray(entry.answers) ? (entry.answers as StoredQuizAttempt["answers"]) : [];
    const clientKey = typeof entry.clientKey === "string" && entry.clientKey ? entry.clientKey : undefined;
    attempts.push({
      ...(clientKey ? { clientKey } : {}),
      quizType,
      courseSlug,
      ...(lessonSlug ? { lessonSlug } : {}),
      score: Math.max(0, Math.trunc(score)),
      total: Math.max(1, Math.trunc(total)),
      percent: Number.isFinite(percent) ? Math.round(percent) : Math.round((score / total) * 100),
      passed: entry.passed === true,
      answers,
      createdAt,
    });
    if (attempts.length >= MAX_LOCAL_ATTEMPTS) break;
  }
  return attempts;
}

function sanitizeNotes(raw: unknown): StoredLessonNote[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const notes = new Map<string, StoredLessonNote>();
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    const lessonSlug = typeof entry.lessonSlug === "string" ? entry.lessonSlug : "";
    const body = typeof entry.body === "string" ? entry.body : "";
    const updatedAt = typeof entry.updatedAt === "string" ? entry.updatedAt : "";
    if (!courseSlug || !lessonSlug || !body.trim() || !updatedAt) continue;
    const key = `${courseSlug}:${lessonSlug}`;
    const existing = notes.get(key);
    if (existing && Date.parse(existing.updatedAt) >= Date.parse(updatedAt)) continue;
    notes.set(key, { courseSlug, lessonSlug, body: body.slice(0, 5000), updatedAt });
    if (notes.size >= MAX_LOCAL_NOTES) break;
  }
  return Array.from(notes.values());
}

function sanitizeBookmarks(raw: unknown): StoredLessonBookmark[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const bookmarks: StoredLessonBookmark[] = [];
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue;
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    const lessonSlug = typeof entry.lessonSlug === "string" ? entry.lessonSlug : "";
    if (!courseSlug || !lessonSlug) continue;
    const kind: BookmarkKind = entry.kind === "favorite" ? "favorite" : "bookmark";
    const createdAt = typeof entry.createdAt === "string" ? entry.createdAt : new Date().toISOString();
    const key = `${courseSlug}:${lessonSlug}:${kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bookmarks.push({ courseSlug, lessonSlug, kind, createdAt });
    if (bookmarks.length >= MAX_LOCAL_BOOKMARKS) break;
  }
  return bookmarks;
}

/**
 * Snapshot cache — REQUIRED by `useSyncExternalStore`.
 * React compares snapshot references; returning a fresh object for each read
 * causes an infinite re-render loop. Cache separately per guest/user store and
 * only re-parse when its raw localStorage value changes.
 */
export function getProgress(userId?: string | null): UserProgress {
  if (!isBrowser()) return defaultProgress;

  const key = storageKey(userId);
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch (error) {
    console.warn("[progress] localStorage is not readable:", error);
    return snapshotCache.get(key)?.snapshot ?? defaultProgress;
  }

  const cached = snapshotCache.get(key);
  if (raw === null) {
    if (cached?.raw === null) return cached.snapshot;
    snapshotCache.set(key, { raw: null, snapshot: defaultProgress });
    return defaultProgress;
  }

  if (raw === cached?.raw) return cached.snapshot;

  let parsed: UserProgress;
  try {
    parsed = sanitizeProgress(JSON.parse(raw));
  } catch (error) {
    console.warn("[progress] stored progress is corrupt, resetting:", error);
    parsed = defaultProgress;
  }

  snapshotCache.set(key, { raw, snapshot: parsed });
  return parsed;
}

function saveProgress(next: UserProgress, userId?: string | null): boolean {
  if (!isBrowser()) return false;

  const key = storageKey(userId);
  const raw = JSON.stringify(next);
  let saved = true;
  let cachedRaw: string | null = raw;
  try {
    window.localStorage.setItem(key, raw);
  } catch (error) {
    // Safari private mode / quota errors must not freeze the UI, but we
    // surface them instead of hiding them. Keep the in-memory snapshot usable
    // while localStorage is read-only; otherwise the next getProgress() would
    // immediately replace it with the older persisted value.
    saved = false;
    try {
      cachedRaw = window.localStorage.getItem(key);
    } catch {
      cachedRaw = snapshotCache.get(key)?.raw ?? null;
    }
    console.warn("[progress] could not persist to localStorage:", error);
  }

  snapshotCache.set(key, { raw: cachedRaw, snapshot: next });
  emitProgressChange(key);
  return saved;
}

/** Remove legacy guest data only after a user-scoped copy has been persisted. */
export function clearGuestProgress(): boolean {
  if (!isBrowser()) return false;

  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn("[progress] could not clear migrated guest progress:", error);
    return false;
  }

  snapshotCache.set(STORAGE_KEY, { raw: null, snapshot: defaultProgress });
  emitProgressChange(STORAGE_KEY);
  return true;
}

export function subscribeProgress(callback: () => void, userId?: string | null) {
  if (!isBrowser()) return () => {};

  const key = storageKey(userId);
  const handler = (event: Event) => {
    if ((event as CustomEvent<string>).detail === key) callback();
  };
  const storageHandler = (event: StorageEvent) => {
    if (event.key === key) {
      // Another tab changed this store — drop only its cache entry.
      snapshotCache.delete(key);
      callback();
    }
  };

  window.addEventListener(PROGRESS_EVENT, handler);
  window.addEventListener("storage", storageHandler);

  return () => {
    window.removeEventListener(PROGRESS_EVENT, handler);
    window.removeEventListener("storage", storageHandler);
  };
}

export function markLessonComplete(courseSlug: string, lessonSlug: string, userId?: string | null) {
  const current = getProgress(userId);
  const key = `${courseSlug}:${lessonSlug}`;
  const now = new Date().toISOString();
  const day = localDayISO();
  const safeDays = Array.isArray(current.learningDays) ? current.learningDays : [];
  const completedAt = earliestTimestamp(current.lessons[key]?.completedAt, now) ?? now;

  const next: UserProgress = {
    ...current,
    lessons: {
      ...current.lessons,
      [key]: { courseSlug, lessonSlug, completed: true, status: "completed", completedAt, updatedAt: now },
    },
    learningDays: safeDays.includes(day) ? safeDays : [...safeDays, day],
    updatedAt: now,
  };

  saveProgress(next, userId);
}

export function markLessonStarted(courseSlug: string, lessonSlug: string, userId?: string | null) {
  const current = getProgress(userId);
  const key = `${courseSlug}:${lessonSlug}`;
  const existing = current.lessons[key];
  if (existing?.completed) return; // never downgrade

  const now = new Date().toISOString();
  const next: UserProgress = {
    ...current,
    lessons: {
      ...current.lessons,
      [key]: { courseSlug, lessonSlug, completed: false, status: "in_progress", updatedAt: now },
    },
    updatedAt: now,
  };

  saveProgress(next, userId);
}

export function recordQuizAttempt(attempt: StoredQuizAttempt, userId?: string | null) {
  const current = getProgress(userId);
  const existing = current.quizAttempts ?? [];
  // Idempotency: attempts carry a clientKey; re-recording the same key is a no-op.
  if (attempt.clientKey && existing.some((item) => item.clientKey === attempt.clientKey)) {
    return false;
  }

  const day = localDayISO();
  const safeDays = Array.isArray(current.learningDays) ? current.learningDays : [];
  const next: UserProgress = {
    ...current,
    quizAttempts: [...existing, attempt].slice(-MAX_LOCAL_ATTEMPTS),
    learningDays: safeDays.includes(day) ? safeDays : [...safeDays, day],
    updatedAt: attempt.createdAt,
  };

  saveProgress(next, userId);
  return true;
}

export function getQuizAttempts(userId?: string | null): StoredQuizAttempt[] {
  return getProgress(userId).quizAttempts ?? [];
}

export function saveNote(courseSlug: string, lessonSlug: string, body: string, userId?: string | null): StoredLessonNote | null {
  const trimmed = body.trim().slice(0, MAX_NOTE_BODY);
  if (!trimmed) return null;

  const current = getProgress(userId);
  const notes = current.notes ?? [];
  const key = `${courseSlug}:${lessonSlug}`;
  const now = new Date().toISOString();
  // Last-writer-wins against any mirror we may have from the server.
  const next: StoredLessonNote = { courseSlug, lessonSlug, body: trimmed, updatedAt: now };
  const updated = [...notes.filter((note) => `${note.courseSlug}:${note.lessonSlug}` !== key), next];

  const day = localDayISO();
  const safeDays = Array.isArray(current.learningDays) ? current.learningDays : [];
  saveProgress(
    {
      ...current,
      notes: updated.slice(-MAX_LOCAL_NOTES),
      learningDays: safeDays.includes(day) ? safeDays : [...safeDays, day],
      updatedAt: now,
    },
    userId,
  );
  return next;
}

export function deleteNote(courseSlug: string, lessonSlug: string, userId?: string | null) {
  const current = getProgress(userId);
  const notes = current.notes ?? [];
  const key = `${courseSlug}:${lessonSlug}`;
  saveProgress(
    {
      ...current,
      notes: notes.filter((note) => `${note.courseSlug}:${note.lessonSlug}` !== key),
      updatedAt: new Date().toISOString(),
    },
    userId,
  );
}

export function getNote(courseSlug: string, lessonSlug: string, userId?: string | null): StoredLessonNote | null {
  const key = `${courseSlug}:${lessonSlug}`;
  return (getProgress(userId).notes ?? []).find((note) => `${note.courseSlug}:${note.lessonSlug}` === key) ?? null;
}

export function toggleBookmark(courseSlug: string, lessonSlug: string, kind: BookmarkKind = "bookmark", userId?: string | null): { active: boolean } {
  const current = getProgress(userId);
  const bookmarks = current.bookmarks ?? [];
  const key = `${courseSlug}:${lessonSlug}:${kind}`;
  const existing = bookmarks.find((item) => `${item.courseSlug}:${item.lessonSlug}:${item.kind}` === key);

  if (existing) {
    saveProgress(
      {
        ...current,
        bookmarks: bookmarks.filter((item) => `${item.courseSlug}:${item.lessonSlug}:${item.kind}` !== key),
        updatedAt: new Date().toISOString(),
      },
      userId,
    );
    return { active: false };
  }

  const next: StoredLessonBookmark = { courseSlug, lessonSlug, kind, createdAt: new Date().toISOString() };
  saveProgress(
    {
      ...current,
      bookmarks: [...bookmarks, next].slice(-MAX_LOCAL_BOOKMARKS),
      updatedAt: next.createdAt,
    },
    userId,
  );
  return { active: true };
}

export function isBookmarked(courseSlug: string, lessonSlug: string, kind: BookmarkKind = "bookmark", userId?: string | null): boolean {
  const key = `${courseSlug}:${lessonSlug}:${kind}`;
  return (getProgress(userId).bookmarks ?? []).some((item) => `${item.courseSlug}:${item.lessonSlug}:${item.kind}` === key);
}

export function markExerciseComplete(exerciseSlug: string, userId?: string | null) {
  const current = getProgress(userId);
  const now = new Date().toISOString();
  const day = localDayISO();
  const safeDays = Array.isArray(current.learningDays) ? current.learningDays : [];
  const completedAt = earliestTimestamp(current.exercises[exerciseSlug]?.completedAt, now) ?? now;

  const next: UserProgress = {
    ...current,
    exercises: {
      ...current.exercises,
      [exerciseSlug]: { exerciseSlug, completed: true, completedAt },
    },
    learningDays: safeDays.includes(day) ? safeDays : [...safeDays, day],
    updatedAt: now,
  };

  saveProgress(next, userId);
}

/**
 * Merge a remote (server/DB) progress snapshot into a specific local store.
 * Union semantics: a lesson/exercise is completed if either side says so;
 * the earliest completedAt wins.
 */
export function mergeProgress(remote: UserProgress, userId?: string | null): boolean {
  if (!isBrowser()) return false;
  const local = getProgress(userId);

  const lessons: Record<string, LessonProgress> = { ...local.lessons };
  for (const [key, item] of Object.entries(remote.lessons ?? {})) {
    if (!item?.completed) continue;
    const existing = lessons[key];
    const completedAt = earliestTimestamp(existing?.completedAt, item.completedAt);
    const updatedAt = [existing?.updatedAt, item.updatedAt, completedAt]
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1);
    lessons[key] = {
      ...existing,
      ...item,
      completed: true,
      status: "completed",
      ...(completedAt ? { completedAt } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    };
  }

  const exercises: UserProgress["exercises"] = { ...local.exercises };
  for (const [key, item] of Object.entries(remote.exercises ?? {})) {
    if (!item?.completed) continue;
    const existing = exercises[key];
    const completedAt = earliestTimestamp(existing?.completedAt, item.completedAt);
    exercises[key] = {
      ...existing,
      ...item,
      completed: true,
      ...(completedAt ? { completedAt } : {}),
    };
  }

  // In-progress lessons: keep whichever side is newer; completed wins over in_progress.
  for (const [key, item] of Object.entries(remote.lessons ?? {})) {
    if (item?.completed) continue; // handled above
    const existing = lessons[key];
    const remoteUpdated = Date.parse(item?.updatedAt ?? "") || 0;
    const localUpdated = Date.parse(existing?.updatedAt ?? "") || 0;
    if (!existing || (!existing.completed && remoteUpdated >= localUpdated)) {
      lessons[key] = {
        ...existing,
        ...item,
        completed: existing?.completed === true,
        status: existing?.completed ? "completed" : "in_progress",
        ...(existing?.completedAt ? { completedAt: existing.completedAt } : {}),
        updatedAt: item?.updatedAt ?? existing?.updatedAt,
      };
    }
  }

  const learningDays = Array.from(new Set([...(local.learningDays ?? []), ...(remote.learningDays ?? [])])).sort();

  // Quiz attempts — union by clientKey (fallback: full-key hash). Server side
  // re-grades before storing, so imported scores are trustworthy.
  const attempts = new Map<string, StoredQuizAttempt>();
  const attemptKey = (item: StoredQuizAttempt) =>
    item.clientKey ?? `${item.quizType}:${item.courseSlug}:${item.lessonSlug ?? ""}:${item.createdAt}:${item.score}/${item.total}`;
  for (const attempt of local.quizAttempts ?? []) attempts.set(attemptKey(attempt), attempt);
  for (const attempt of remote.quizAttempts ?? []) {
    if (!attempt || typeof attempt.courseSlug !== "string") continue;
    const key = attemptKey(attempt);
    if (!attempts.has(key)) attempts.set(key, attempt);
  }

  // Notes — last-writer-wins by updatedAt.
  const notes = new Map<string, StoredLessonNote>();
  for (const note of local.notes ?? []) notes.set(`${note.courseSlug}:${note.lessonSlug}`, note);
  for (const note of remote.notes ?? []) {
    if (!note?.body?.trim()) continue;
    const key = `${note.courseSlug}:${note.lessonSlug}`;
    const existing = notes.get(key);
    if (!existing || Date.parse(note.updatedAt) >= Date.parse(existing.updatedAt)) {
      notes.set(key, note);
    }
  }

  // Bookmarks — union.
  const bookmarks = new Map<string, StoredLessonBookmark>();
  for (const bookmark of local.bookmarks ?? []) bookmarks.set(`${bookmark.courseSlug}:${bookmark.lessonSlug}:${bookmark.kind}`, bookmark);
  for (const bookmark of remote.bookmarks ?? []) {
    if (!bookmark?.courseSlug || !bookmark?.lessonSlug) continue;
    const key = `${bookmark.courseSlug}:${bookmark.lessonSlug}:${bookmark.kind}`;
    if (!bookmarks.has(key)) bookmarks.set(key, bookmark);
  }

  const next: UserProgress = {
    lessons,
    exercises,
    learningDays,
    ...(attempts.size ? { quizAttempts: Array.from(attempts.values()).slice(-MAX_LOCAL_ATTEMPTS) } : {}),
    ...(notes.size ? { notes: Array.from(notes.values()) } : {}),
    ...(bookmarks.size ? { bookmarks: Array.from(bookmarks.values()) } : {}),
    updatedAt: new Date().toISOString(),
  };

  return saveProgress(next, userId);
}

export function resetProgress(userId?: string | null) {
  saveProgress(defaultProgress, userId);
}

export function getLessonProgress(courseSlug: string, lessonSlug: string, userId?: string | null): LessonProgress | null {
  const progress = getProgress(userId);
  const key = `${courseSlug}:${lessonSlug}`;
  return progress.lessons[key] ?? null;
}

export function isLessonCompleted(courseSlug: string, lessonSlug: string, userId?: string | null): boolean {
  return Boolean(getLessonProgress(courseSlug, lessonSlug, userId)?.completed);
}

export function getCourseProgress(courseSlug: string, lessonSlugs: string[], userId?: string | null): CourseProgress {
  const progress = getProgress(userId);
  const completedLessons = lessonSlugs.filter((lessonSlug) => {
    const key = `${courseSlug}:${lessonSlug}`;
    return progress.lessons[key]?.completed;
  }).length;

  const totalLessons = lessonSlugs.length;
  const percent = totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);

  return {
    courseSlug,
    completedLessons,
    totalLessons,
    percent,
  };
}

export function isExerciseCompleted(exerciseSlug: string, userId?: string | null): boolean {
  return Boolean(getProgress(userId).exercises[exerciseSlug]?.completed);
}
