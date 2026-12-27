// Aggregates the per-course quiz banks. Server-only usage for grading;
// client code receives sanitized PublicQuizQuestion[] via props or the API.
import type { PublicQuizQuestion, QuizQuestion, QuizType } from "@/types";
import { toPublicQuizQuestion } from "@/features/quiz/grading";
import { algorithmsQuizzes } from "./algorithms";
import { cssFundamentalsQuizzes } from "./css-fundamentals";
import { gitGithubQuizzes } from "./git-github";
import { htmlBasicsQuizzes } from "./html-basics";
import { jsIntroQuizzes } from "./js-intro";
import { nodejsQuizzes } from "./nodejs";
import { pythonQuizzes } from "./python";
import { reactQuizzes } from "./react";
import { sqlQuizzes } from "./sql";
import { typescriptQuizzes } from "./typescript";
import type { CourseQuizSet } from "./types";

const quizSets: Record<string, CourseQuizSet> = {
  "html-basics": htmlBasicsQuizzes,
  "css-fundamentals": cssFundamentalsQuizzes,
  "js-intro": jsIntroQuizzes,
  react: reactQuizzes,
  "git-github": gitGithubQuizzes,
  typescript: typescriptQuizzes,
  nodejs: nodejsQuizzes,
  python: pythonQuizzes,
  sql: sqlQuizzes,
  algorithms: algorithmsQuizzes,
};

export function getLessonQuiz(courseSlug: string, lessonSlug: string): QuizQuestion[] | null {
  const questions = quizSets[courseSlug]?.lessonQuizzes[lessonSlug];
  return questions && questions.length > 0 ? questions : null;
}

export function getCourseFinalExam(courseSlug: string): QuizQuestion[] | null {
  const questions = quizSets[courseSlug]?.finalExam;
  return questions && questions.length > 0 ? questions : null;
}

export function getQuizQuestions(quizType: QuizType, courseSlug: string, lessonSlug?: string | null): QuizQuestion[] | null {
  if (quizType === "course") return getCourseFinalExam(courseSlug);
  if (!lessonSlug) return null;
  return getLessonQuiz(courseSlug, lessonSlug);
}

export function getPublicQuizQuestions(quizType: QuizType, courseSlug: string, lessonSlug?: string | null): PublicQuizQuestion[] | null {
  const questions = getQuizQuestions(quizType, courseSlug, lessonSlug);
  return questions ? questions.map(toPublicQuizQuestion) : null;
}

/** Every quiz in the bank — used by QA scripts to guarantee coverage. */
export function getAllQuizSets(): CourseQuizSet[] {
  return Object.values(quizSets);
}
