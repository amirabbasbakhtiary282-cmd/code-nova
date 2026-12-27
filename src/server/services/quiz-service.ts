// Server-side quiz orchestration: expose answer-free quizzes to clients and
// grade submissions against the authoritative bank. The answer key NEVER
// leaves this module boundary except as per-answer correctness AFTER grading.
import { getQuizQuestions } from "@/content/quizzes";
import { gradeQuiz, QUIZ_PASS_PERCENT } from "@/features/quiz/grading";
import type { PublicQuizQuestion, QuizGradingResult, QuizType } from "@/types";

export { QUIZ_PASS_PERCENT };

export function getPublicQuiz(quizType: QuizType, courseSlug: string, lessonSlug?: string | null): PublicQuizQuestion[] | null {
  const questions = getQuizQuestions(quizType, courseSlug, lessonSlug);
  if (!questions) return null;
  return questions.map((question) => ({
    id: question.id,
    type: question.type,
    topic: question.topic,
    prompt: question.prompt,
    options: question.options.map((option) => ({ id: option.id, text: option.text })),
    points: question.points,
  }));
}

export interface GradeInput {
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string | null;
  answers: Array<{ questionId: string; selectedOptionIds: string[] }>;
}

/**
 * Grades selections against the authoritative bank.
 * Returns null when the quiz does not exist OR any submitted questionId is
 * unknown to it — the caller decides between 400 (live submit) and silent
 * skip (idempotent guest merge).
 */
export function gradeSubmissionAgainstBank(
  input: GradeInput,
): { result: QuizGradingResult; lessonId: number | null } | null {
  const questions = getQuizQuestions(input.quizType, input.courseSlug, input.lessonSlug);
  if (!questions) return null;

  const knownIds = new Set(questions.map((question) => question.id));
  const seenIds = new Set(input.answers.map((answer) => answer?.questionId));
  // Live submissions must reference known questions; an attempt that mixes
  // foreign ids is rejected wholesale rather than silently mis-scored.
  for (const id of seenIds) {
    if (typeof id !== "string" || !knownIds.has(id)) return null;
  }

  return { result: gradeQuiz(questions, input.answers), lessonId: null };
}

