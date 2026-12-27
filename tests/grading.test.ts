import { describe, expect, it } from "vitest";
import {
  QUIZ_PASS_PERCENT,
  gradeQuiz,
  isValidSelection,
  toPublicQuizQuestion,
} from "@/features/quiz/grading";
import { getPublicQuiz, gradeSubmissionAgainstBank } from "@/server/services/quiz-service";
import { getQuizQuestions } from "@/content/quizzes";
import { getAllQuizSets } from "@/content/quizzes";
import type { QuizQuestion } from "@/types";

const single: QuizQuestion = {
  id: "q1",
  type: "single",
  topic: "موضوع",
  prompt: "پرامپت",
  options: [
    { id: "a", text: "گزینه الف" },
    { id: "b", text: "گزینه ب" },
    { id: "c", text: "گزینه ج" },
    { id: "d", text: "گزینه د" },
  ],
  correctOptionIds: ["b"],
  explanation: "چون …",
  points: 1,
};

const multi: QuizQuestion = {
  id: "q2",
  type: "multiple",
  topic: "مبحث چندگزینه‌ای",
  prompt: "پرامپت",
  options: [
    { id: "a", text: "آ" },
    { id: "b", text: "ب" },
    { id: "c", text: "پ" },
    { id: "d", text: "ت" },
  ],
  correctOptionIds: ["a", "c"],
  explanation: "چون …",
  points: 2,
};

describe("isValidSelection", () => {
  it("rejects empty selections, unknown ids, duplicates and multi-select on single-choice", () => {
    expect(isValidSelection(single, [])).toBe(false);
    expect(isValidSelection(single, ["x"])).toBe(false);
    expect(isValidSelection(single, ["a", "a"])).toBe(false);
    expect(isValidSelection(single, ["a", "b"])).toBe(false);
    expect(isValidSelection(single, ["b"])).toBe(true);
    expect(isValidSelection(multi, ["a", "c"])).toBe(true);
  });
});

describe("gradeQuiz", () => {
  const questions = [single, multi];

  it("grades a fully correct submission as passed and awards points", () => {
    const result = gradeQuiz(questions, [
      { questionId: "q1", selectedOptionIds: ["b"] },
      { questionId: "q2", selectedOptionIds: ["a", "c"] },
    ]);
    expect(result.score).toBe(3);
    expect(result.total).toBe(3);
    expect(result.percent).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.weakTopics).toEqual([]);
  });

  it("requires an exact set for multi-select (missing or extra ids fail)", () => {
    for (const selection of [["a"], ["a", "b", "c"], ["a", "b"], ["c"]]) {
      const result = gradeQuiz([multi], [{ questionId: "q2", selectedOptionIds: selection }]);
      expect(result.answers[0].correct).toBe(false);
      expect(result.score).toBe(0);
    }
    const exact = gradeQuiz([multi], [{ questionId: "q2", selectedOptionIds: ["c", "a"] }]);
    expect(exact.answers[0].correct).toBe(true);
  });

  it("reports weak topics for incorrect answers", () => {
    const result = gradeQuiz(questions, [
      { questionId: "q1", selectedOptionIds: ["a"] },
      { questionId: "q2", selectedOptionIds: ["a", "c"] },
    ]);
    expect(result.passed).toBe(true); // 2/3 = 67% ≥ 60
    expect(result.weakTopics).toEqual(["موضوع"]);
  });

  it("fails submissions below the pass threshold", () => {
    const result = gradeQuiz(questions, [
      { questionId: "q1", selectedOptionIds: ["a"] },
      { questionId: "q2", selectedOptionIds: ["b", "d"] },
    ]);
    expect(result.percent).toBe(0);
    expect(result.passed).toBe(false);
    expect(QUIZ_PASS_PERCENT).toBe(60);
  });

  it("treats tampered/invalid selections as wrong answers", () => {
    const result = gradeQuiz(questions, [
      { questionId: "q1", selectedOptionIds: ["b", "c"] }, // two picks for a single question
      { questionId: "q2", selectedOptionIds: ["z"] }, // unknown option
    ]);
    expect(result.score).toBe(0);
    expect(result.answers.every((answer) => !answer.correct)).toBe(true);
  });

  it("ignores answers to questions not in the bank", () => {
    const result = gradeQuiz(questions, [
      { questionId: "q1", selectedOptionIds: ["b"] },
      { questionId: "q2", selectedOptionIds: ["a", "c"] },
      { questionId: "not-in-bank", selectedOptionIds: ["a"] },
    ]);
    expect(result.score).toBe(3);
  });
});

describe("toPublicQuizQuestion / getPublicQuiz", () => {
  it("never exposes correctOptionIds or explanations to clients", () => {
    const pub = toPublicQuizQuestion(single);
    expect(pub).not.toHaveProperty("correctOptionIds");
    expect(pub).not.toHaveProperty("explanation");
    expect(Object.keys(pub).sort()).toEqual(["id", "options", "points", "prompt", "topic", "type"].sort());
  });

  it("strips secrets from every quizzed lesson and course exam in the bank", () => {
    for (const set of getAllQuizSets()) {
      for (const [lessonSlug, questions] of Object.entries(set.lessonQuizzes)) {
        expect(questions.length).toBeGreaterThanOrEqual(3);
        for (const question of getPublicQuiz("lesson", set.courseSlug, lessonSlug) ?? []) {
          expect(question).not.toHaveProperty("correctOptionIds");
          expect(question).not.toHaveProperty("explanation");
        }
      }
      expect(set.finalExam.length).toBeGreaterThanOrEqual(5);
      for (const question of getPublicQuiz("course", set.courseSlug) ?? []) {
        expect(question).not.toHaveProperty("correctOptionIds");
      }
    }
  });
});

describe("gradeSubmissionAgainstBank", () => {
  it("grades correctly with the authoritative bank and returns null for unknown quizzes", () => {
    const questions = getQuizQuestions("lesson", "js-intro", "what-is-javascript");
    expect(questions).toBeTruthy();
    const graded = gradeSubmissionAgainstBank({
      quizType: "lesson",
      courseSlug: "js-intro",
      lessonSlug: "what-is-javascript",
      answers: questions!.map((question) => ({ questionId: question.id, selectedOptionIds: question.correctOptionIds })),
    });
    expect(graded).not.toBeNull();
    expect(graded!.result.percent).toBe(100);
    expect(graded!.result.passed).toBe(true);

    const unknown = gradeSubmissionAgainstBank({
      quizType: "lesson",
      courseSlug: "js-intro",
      lessonSlug: "no-such-lesson",
      answers: [],
    });
    expect(unknown).toBeNull();

    const tampered = gradeSubmissionAgainstBank({
      quizType: "lesson",
      courseSlug: "js-intro",
      lessonSlug: "what-is-javascript",
      answers: [{ questionId: "totally-made-up", selectedOptionIds: ["a"] }],
    });
    expect(tampered).toBeNull();
  });
});
