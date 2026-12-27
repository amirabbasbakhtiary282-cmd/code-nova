// Pure quiz grading — shared by the server (authoritative scoring for live
// submissions AND re-grading guest snapshots on merge). Kept free of any
// content imports so this module never pulls the answer key into the client
// bundle; callers pass the authoritative questions in.
import type { PublicQuizQuestion, QuizAnswerResult, QuizGradingResult, QuizQuestion } from "@/types";

export const QUIZ_PASS_PERCENT = 60;

export function toPublicQuizQuestion(question: QuizQuestion): PublicQuizQuestion {
  return {
    id: question.id,
    type: question.type,
    topic: question.topic,
    prompt: question.prompt,
    options: question.options.map((option) => ({ id: option.id, text: option.text })),
    points: question.points,
  };
}

export function isValidSelection(question: QuizQuestion, selected: unknown): selected is string[] {
  if (!Array.isArray(selected)) return false;
  if (selected.length === 0 || selected.length > question.options.length) return false;
  const optionIds = new Set(question.options.map((option) => option.id));
  const unique = new Set(selected.filter((id): id is string => typeof id === "string"));
  if (unique.size !== selected.length) return false;
  for (const id of unique) {
    if (!optionIds.has(id)) return false;
  }
  if (question.type === "single" && unique.size !== 1) return false;
  return true;
}

export interface QuizSelectionInput {
  questionId: string;
  selectedOptionIds: string[];
}

/** Exact-match grading for both single and multiple choice. */
export function gradeQuiz(questions: QuizQuestion[], rawAnswers: QuizSelectionInput[]): QuizGradingResult {
  const selectionById = new Map<string, string[]>();
  for (const raw of rawAnswers) {
    if (!raw || typeof raw.questionId !== "string") continue;
    selectionById.set(raw.questionId, Array.isArray(raw.selectedOptionIds) ? raw.selectedOptionIds : []);
  }

  let score = 0;
  let total = 0;
  const answers: QuizAnswerResult[] = [];
  const weakTopics = new Set<string>();

  for (const question of questions) {
    const points = Number.isFinite(question.points) && question.points > 0 ? Math.floor(question.points) : 1;
    total += points;

    const selected = selectionById.get(question.id) ?? [];
    const valid = isValidSelection(question, selected);
    const effectiveSelection = valid ? selected : [];

    const correctSet = new Set(question.correctOptionIds);
    const selectedSet = new Set(effectiveSelection);
    const isCorrect =
      valid &&
      correctSet.size === selectedSet.size &&
      [...correctSet].every((id) => selectedSet.has(id));

    if (isCorrect) score += points;
    else weakTopics.add(question.topic);

    answers.push({
      questionId: question.id,
      topic: question.topic,
      selectedOptionIds: effectiveSelection,
      correct: isCorrect,
      pointsAwarded: isCorrect ? points : 0,
      points,
      correctOptionIds: question.correctOptionIds,
      explanation: question.explanation,
    });
  }

  const percent = total === 0 ? 0 : Math.round((score / total) * 100);
  return {
    score,
    total,
    percent,
    passed: percent >= QUIZ_PASS_PERCENT,
    answers,
    weakTopics: Array.from(weakTopics),
  };
}
