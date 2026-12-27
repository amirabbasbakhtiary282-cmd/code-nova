// Defensive server-side validation of client-submitted progress snapshots.
// Never trust the shape coming from localStorage/clients.
import type { ProgressSnapshotDTO } from "@/server/repositories";
import type { BookmarkKind, QuizAnswerResult, QuizType } from "@/types";

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9-]+$/i;
const QUESTION_ID_RE = /^[a-z0-9-]+$/i;
const OPTION_ID_RE = /^[a-z0-9-]+$/i;
const MAX_LESSONS = 500;
const MAX_EXERCISES = 500;
const MAX_LEARNING_DAYS = 3650;
const MAX_ATTEMPTS = 2000;
const MAX_ANSWERS_PER_ATTEMPT = 50;
const MAX_SELECTED_PER_ANSWER = 10;
const MAX_NOTES = 500;
const MAX_BOOKMARKS = 500;
const MAX_NOTE_LENGTH = 5000;
const MAX_CLIENT_KEY = 128;

export function isValidProgressSlug(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength && SLUG_RE.test(value);
}

function isValidTimestamp(value: string): boolean {
  if (!ISO_RE.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value.slice(0, 10);
}

function isValidDay(value: string): boolean {
  if (!DAY_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readEntries(value: unknown, maxEntries: number): Array<[string, unknown]> | null {
  if (value === undefined) return [];
  if (!isPlainObject(value)) return null;
  const entries = Object.entries(value);
  return entries.length <= maxEntries ? entries : null;
}

function readArray(value: unknown, maxEntries: number): unknown[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  return value.length <= maxEntries ? value : null;
}

function optionalTimestamp(value: unknown): string | undefined {
  return typeof value === "string" && isValidTimestamp(value) ? value : undefined;
}

function sanitizeLessons(raw: unknown, now: string): ProgressSnapshotDTO["lessons"] | null {
  const entries = readEntries(raw, MAX_LESSONS);
  if (!entries) return null;

  const lessons: ProgressSnapshotDTO["lessons"] = {};
  for (const [key, value] of entries) {
    if (!isPlainObject(value)) continue;
    const courseSlug = typeof value.courseSlug === "string" ? value.courseSlug : "";
    const lessonSlug = typeof value.lessonSlug === "string" ? value.lessonSlug : "";
    if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) continue;
    if (key !== `${courseSlug}:${lessonSlug}`) continue;

    const updatedAt = optionalTimestamp(value.updatedAt) ?? now;
    if (value.completed === true) {
      const completedAt = optionalTimestamp(value.completedAt) ?? updatedAt;
      lessons[key] = { courseSlug, lessonSlug, completed: true, status: "completed", completedAt, updatedAt: updatedAt < completedAt ? completedAt : updatedAt };
      continue;
    }
    if (value.status === "in_progress") {
      lessons[key] = { courseSlug, lessonSlug, completed: false, status: "in_progress", updatedAt };
      continue;
    }
    // Completed lessons may arrive without `completed: true` when they carry a
    // completedAt (legacy guest snapshots).
    if (typeof value.completedAt === "string" && isValidTimestamp(value.completedAt)) {
      lessons[key] = { courseSlug, lessonSlug, completed: true, status: "completed", completedAt: value.completedAt, updatedAt };
    }
  }
  return lessons;
}

function sanitizeExercises(raw: unknown, now: string): ProgressSnapshotDTO["exercises"] | null {
  const entries = readEntries(raw, MAX_EXERCISES);
  if (!entries) return null;

  const exercises: ProgressSnapshotDTO["exercises"] = {};
  for (const [key, value] of entries) {
    if (!isPlainObject(value)) continue;
    const exerciseSlug = typeof value.exerciseSlug === "string" ? value.exerciseSlug : "";
    const completedAt = optionalTimestamp(value.completedAt) ?? now;
    if (!isValidProgressSlug(exerciseSlug, 190) || key !== exerciseSlug) continue;
    if (value.completed !== true) continue;
    exercises[key] = { exerciseSlug, completed: true, completedAt };
  }
  return exercises;
}

function sanitizeQuizType(value: unknown): QuizType | null {
  return value === "lesson" || value === "course" ? value : null;
}

function sanitizeAnswers(raw: unknown): QuizAnswerResult[] | null {
  const list = readArray(raw, MAX_ANSWERS_PER_ATTEMPT);
  if (!list) return null;

  const answers: QuizAnswerResult[] = [];
  for (const entry of list) {
    if (!isPlainObject(entry)) return null;
    const questionId = typeof entry.questionId === "string" ? entry.questionId : "";
    if (!questionId || questionId.length > 200 || !QUESTION_ID_RE.test(questionId)) return null;

    const selected = readArray(entry.selectedOptionIds, MAX_SELECTED_PER_ANSWER);
    if (!selected) return null;
    const selectedOptionIds: string[] = [];
    for (const id of selected) {
      if (typeof id !== "string" || id.length === 0 || id.length > 64 || !OPTION_ID_RE.test(id)) return null;
      if (selectedOptionIds.includes(id)) return null;
      selectedOptionIds.push(id);
    }

    // The grading service re-derives correctness/points server-side; any
    // client-claimed fields are copied through only as display hints and
    // never trusted. Keep the shape minimal and well-typed.
    answers.push({
      questionId,
      topic: typeof entry.topic === "string" ? entry.topic.slice(0, 120) : "",
      selectedOptionIds,
      correct: entry.correct === true,
      pointsAwarded: 0,
      points: 0,
      correctOptionIds: [],
      explanation: "",
    });
  }
  return answers;
}

function sanitizeAttempts(raw: unknown): ProgressSnapshotDTO["quizAttempts"] | null {
  const list = readArray(raw, MAX_ATTEMPTS);
  if (!list) return null;

  const attempts: NonNullable<ProgressSnapshotDTO["quizAttempts"]> = [];
  for (const entry of list) {
    if (!isPlainObject(entry)) continue;
    const quizType = sanitizeQuizType(entry.quizType);
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    if (!quizType || !isValidProgressSlug(courseSlug, 120)) continue;

    const lessonSlug = entry.lessonSlug === undefined ? undefined : typeof entry.lessonSlug === "string" ? entry.lessonSlug : "";
    if (lessonSlug !== undefined && !isValidProgressSlug(lessonSlug, 120)) continue;

    const createdAt = optionalTimestamp(entry.createdAt) ?? new Date().toISOString();
    const answers = sanitizeAnswers(entry.answers);
    if (!answers) continue;

    const clientKey =
      typeof entry.clientKey === "string" && entry.clientKey.length > 0 && entry.clientKey.length <= MAX_CLIENT_KEY
        ? entry.clientKey
        : undefined;

    // Client-claimed score/total are clamped and re-derived; the merge path
    // re-grades against the bank anyway, so these are display hints only.
    const score = Number.isFinite(Number(entry.score)) ? Math.max(0, Math.trunc(Number(entry.score))) : 0;
    const total = Number.isFinite(Number(entry.total)) ? Math.max(1, Math.trunc(Number(entry.total))) : 1;
    const percent = Math.min(100, Math.round((score / total) * 100));

    attempts.push({
      ...(clientKey ? { clientKey } : {}),
      quizType,
      courseSlug,
      ...(lessonSlug ? { lessonSlug } : {}),
      score,
      total,
      percent,
      passed: percent >= 60,
      answers,
      createdAt,
    });
  }
  return attempts;
}

function sanitizeNotes(raw: unknown): ProgressSnapshotDTO["notes"] | null {
  const list = readArray(raw, MAX_NOTES);
  if (!list) return null;

  const notes: NonNullable<ProgressSnapshotDTO["notes"]> = [];
  for (const entry of list) {
    if (!isPlainObject(entry)) continue;
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    const lessonSlug = typeof entry.lessonSlug === "string" ? entry.lessonSlug : "";
    const body = typeof entry.body === "string" ? entry.body.trim() : "";
    if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) continue;
    if (body.length === 0) continue;
    notes.push({
      courseSlug,
      lessonSlug,
      body: body.slice(0, MAX_NOTE_LENGTH),
      updatedAt: optionalTimestamp(entry.updatedAt) ?? new Date().toISOString(),
    });
  }
  return notes;
}

function sanitizeBookmarks(raw: unknown): ProgressSnapshotDTO["bookmarks"] | null {
  const list = readArray(raw, MAX_BOOKMARKS);
  if (!list) return null;

  const bookmarks: NonNullable<ProgressSnapshotDTO["bookmarks"]> = [];
  for (const entry of list) {
    if (!isPlainObject(entry)) continue;
    const courseSlug = typeof entry.courseSlug === "string" ? entry.courseSlug : "";
    const lessonSlug = typeof entry.lessonSlug === "string" ? entry.lessonSlug : "";
    if (!isValidProgressSlug(courseSlug, 120) || !isValidProgressSlug(lessonSlug, 120)) continue;
    const kind: BookmarkKind = entry.kind === "favorite" ? "favorite" : "bookmark";
    bookmarks.push({
      courseSlug,
      lessonSlug,
      kind,
      createdAt: optionalTimestamp(entry.createdAt) ?? new Date().toISOString(),
    });
  }
  return bookmarks;
}

export function sanitizeSnapshotInput(raw: unknown): ProgressSnapshotDTO | null {
  if (!isPlainObject(raw)) return null;

  const now = new Date().toISOString();
  const lessons = sanitizeLessons(raw.lessons, now);
  const exercises = sanitizeExercises(raw.exercises, now);
  const attempts = sanitizeAttempts(raw.quizAttempts);
  const notes = sanitizeNotes(raw.notes);
  const bookmarks = sanitizeBookmarks(raw.bookmarks);
  if (!lessons || !exercises || !attempts || !notes || !bookmarks) return null;

  const learningDays = Array.isArray(raw.learningDays)
    ? Array.from(new Set(raw.learningDays.filter((day): day is string => typeof day === "string" && isValidDay(day)))).slice(
        0,
        MAX_LEARNING_DAYS,
      )
    : [];

  const updatedAt = optionalTimestamp(raw.updatedAt);

  return { lessons, exercises, learningDays, quizAttempts: attempts, notes, bookmarks, updatedAt };
}
