"use server";

// Quiz server actions. Guests (no session) get the graded result back without
// persistence — the attempt is kept in their local progress store. Logged-in
// users get the attempt re-graded and stored server-side (clientKey makes the
// write idempotent for double-clicks/retries and guest merges).
import { auth } from "@/auth";
import { getRepositories } from "@/server/repositories";
import { isRepositoryNotFoundError } from "@/server/repositories";
import { gradeSubmissionAgainstBank } from "@/server/services/quiz-service";
import { isValidProgressSlug } from "@/server/services/progress-validation";
import type { Session } from "next-auth";
import type { QuizAttemptRecord, QuizGradingResult, QuizType } from "@/types";

const MAX_ANSWERS = 50;
const MAX_SELECTION = 10;
const CLIENT_KEY_RE = /^[a-z0-9-]{8,64}$/i;

function sessionUserId(session: Session | null): number | null {
  const id = Number(session?.user?.id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export interface SubmitQuizInput {
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string | null;
  answers: Array<{ questionId: string; selectedOptionIds: string[] }>;
  /** Client-generated idempotency key (optional). */
  clientKey?: string;
}

export type SubmitQuizResult =
  | { ok: true; result: QuizGradingResult; attempt: QuizAttemptRecord | null; stored: boolean }
  | { ok: false; error: string };

function sanitizeSubmitInput(raw: SubmitQuizInput): SubmitQuizInput | null {
  if (!raw || typeof raw !== "object") return null;
  const quizType = raw.quizType === "course" ? "course" : raw.quizType === "lesson" ? "lesson" : null;
  const courseSlug = typeof raw.courseSlug === "string" ? raw.courseSlug : "";
  if (!quizType || !isValidProgressSlug(courseSlug, 120)) return null;

  const lessonSlug = raw.lessonSlug == null ? null : typeof raw.lessonSlug === "string" ? raw.lessonSlug : "";
  if (lessonSlug !== null && !isValidProgressSlug(lessonSlug, 120)) return null;
  if (quizType === "lesson" && !lessonSlug) return null;

  if (!Array.isArray(raw.answers) || raw.answers.length > MAX_ANSWERS) return null;
  const answers: SubmitQuizInput["answers"] = [];
  for (const entry of raw.answers) {
    if (!entry || typeof entry.questionId !== "string" || entry.questionId.length > 200) return null;
    if (!Array.isArray(entry.selectedOptionIds) || entry.selectedOptionIds.length > MAX_SELECTION) return null;
    const selectedOptionIds: string[] = [];
    for (const id of entry.selectedOptionIds) {
      if (typeof id !== "string" || id.length > 64) return null;
      if (!selectedOptionIds.includes(id)) selectedOptionIds.push(id);
    }
    answers.push({ questionId: entry.questionId, selectedOptionIds });
  }

  const clientKey = typeof raw.clientKey === "string" && CLIENT_KEY_RE.test(raw.clientKey) ? raw.clientKey : undefined;

  return { quizType, courseSlug, lessonSlug, answers, clientKey };
}

export async function submitQuiz(raw: SubmitQuizInput): Promise<SubmitQuizResult> {
  const input = sanitizeSubmitInput(raw);
  if (!input) return { ok: false, error: "درخواست نامعتبر است؛ دوباره تلاش کن." };

  const graded = gradeSubmissionAgainstBank({
    quizType: input.quizType,
    courseSlug: input.courseSlug,
    lessonSlug: input.lessonSlug,
    answers: input.answers,
  });
  if (!graded) return { ok: false, error: "این آزمون پیدا نشد یا پاسخ‌ها معتبر نیستند." };

  const userId = sessionUserId(await auth());
  if (!userId) {
    // Guest: return the graded result without storing it server-side.
    return { ok: true, result: graded.result, attempt: null, stored: false };
  }

  try {
    const attempt = await getRepositories().quiz.recordAttempt(userId, {
      quizType: input.quizType,
      courseSlug: input.courseSlug,
      ...(input.lessonSlug ? { lessonSlug: input.lessonSlug } : {}),
      score: graded.result.score,
      total: graded.result.total,
      answers: graded.result.answers,
      ...(input.clientKey ? { clientKey: input.clientKey } : {}),
    });
    // Quiz activity counts as a learning day for streaks (via stored timestamp).
    try {
      await getRepositories().audit.log(userId, "quiz_submitted", {
        quizType: input.quizType,
        courseSlug: input.courseSlug,
        lessonSlug: input.lessonSlug ?? null,
        passed: graded.result.passed,
        attemptId: attempt.id,
      });
    } catch (auditError) {
      // Auditing must never break a quiz submission.
      console.warn("[quiz-actions] audit log failed:", auditError);
    }
    return { ok: true, result: graded.result, attempt, stored: true };
  } catch (error) {
    console.error("[quiz-actions] recordAttempt failed:", error);
    return { ok: false, error: "ثبت نتیجه آزمون با خطا مواجه شد؛ دوباره تلاش کن." };
  }
}

export interface AttemptFilter {
  quizType?: QuizType;
  courseSlug?: string;
  lessonSlug?: string;
  limit?: number;
}

export async function listMyQuizAttempts(filter?: AttemptFilter): Promise<QuizAttemptRecord[]> {
  const userId = sessionUserId(await auth());
  if (!userId) return [];

  const safe: AttemptFilter = {};
  if (filter?.quizType === "lesson" || filter?.quizType === "course") safe.quizType = filter.quizType;
  if (typeof filter?.courseSlug === "string" && isValidProgressSlug(filter.courseSlug, 120)) safe.courseSlug = filter.courseSlug;
  if (typeof filter?.lessonSlug === "string" && isValidProgressSlug(filter.lessonSlug, 120)) safe.lessonSlug = filter.lessonSlug;
  if (typeof filter?.limit === "number" && Number.isFinite(filter.limit)) safe.limit = Math.min(Math.max(Math.trunc(filter.limit), 1), 100);

  return getRepositories().quiz.listAttempts(userId, safe);
}
