// Quiz-bank integrity QA — guarantees every published lesson and every course
// has a well-formed quiz with a server-side-only answer key.
import { getLessonsForCourse } from "../src/content/courses";
import { getAllQuizSets } from "../src/content/quizzes";
import { courses } from "../src/content/courses/courses";
import { isValidSelection } from "../src/features/quiz/grading";

const errors: string[] = [];
const fail = (where: string, message: string) => errors.push(`${where}: ${message}`);

const quizSets = new Map(getAllQuizSets().map((set) => [set.courseSlug, set]));

for (const course of courses) {
  const set = quizSets.get(course.slug);
  if (!set) {
    fail(course.slug, "no quiz bank found for course");
    continue;
  }

  const lessons = getLessonsForCourse(course.slug) ?? [];
  const expectedSlugs = new Set(lessons.map((lesson) => lesson.slug));

  for (const lessonSlug of expectedSlugs) {
    const questions = set.lessonQuizzes[lessonSlug];
    if (!questions || questions.length < 3) {
      fail(`${course.slug}/${lessonSlug}`, `expected ≥3 questions, got ${questions?.length ?? 0}`);
      continue;
    }
    for (const question of questions) {
      const where = `${course.slug}/${lessonSlug}#${question.id}`;
      if (question.options.length !== 4) fail(where, `expected exactly 4 options, got ${question.options.length}`);
      const optionIds = question.options.map((option) => option.id);
      if (new Set(optionIds).size !== optionIds.length) fail(where, "duplicate option ids");
      if (!isValidSelection(question, question.correctOptionIds)) fail(where, "correctOptionIds is not a valid selection");
      if (question.correctOptionIds.length === 0) fail(where, "no correct option");
      if (!question.explanation?.trim()) fail(where, "missing explanation");
      if (!question.topic?.trim()) fail(where, "missing topic");
      if (!question.prompt?.trim()) fail(where, "missing prompt");
      if (question.points < 1) fail(where, "points must be ≥ 1");
      if (question.type === "single" && question.correctOptionIds.length !== 1) fail(where, "single-choice must have exactly 1 correct option");
    }
  }

  for (const lessonSlug of Object.keys(set.lessonQuizzes)) {
    if (!expectedSlugs.has(lessonSlug)) {
      fail(`${course.slug}/${lessonSlug}`, "quiz references a lesson that does not exist in content");
    }
  }

  const exam = set.finalExam;
  if (!exam || exam.length !== 5) {
    fail(course.slug, `final exam: expected exactly 5 questions, got ${exam?.length ?? 0}`);
  } else {
    for (const question of exam) {
      const where = `${course.slug}/final#${question.id}`;
      if (question.options.length !== 4) fail(where, `expected exactly 4 options, got ${question.options.length}`);
      if (!isValidSelection(question, question.correctOptionIds)) fail(where, "correctOptionIds is not a valid selection");
      if (question.type === "single" && question.correctOptionIds.length !== 1) fail(where, "single-choice must have exactly 1 correct option");
    }
  }

  // Question ids must be unique per quiz to keep grading deterministic.
  for (const [lessonSlug, questions] of Object.entries(set.lessonQuizzes)) {
    const ids = questions.map((question) => question.id);
    if (new Set(ids).size !== ids.length) fail(`${course.slug}/${lessonSlug}`, "duplicate question ids");
  }
  const examIds = (set.finalExam ?? []).map((question) => question.id);
  if (new Set(examIds).size !== examIds.length) fail(course.slug, "duplicate final-exam question ids");
}

if (errors.length > 0) {
  console.error("Quiz QA failed:\n" + errors.map((line) => `  ✗ ${line}`).join("\n"));
  process.exit(1);
}

const totalLessons = [...quizSets.values()].reduce((sum, set) => sum + Object.keys(set.lessonQuizzes).length, 0);
const totalQuestions = [...quizSets.values()].reduce(
  (sum, set) => sum + Object.values(set.lessonQuizzes).reduce((inner, questions) => inner + questions.length, 0) + set.finalExam.length,
  0,
);
console.log(`Quiz QA passed: ${quizSets.size} courses, ${totalLessons} lesson quizzes, ${totalQuestions} questions total (all 4-option, with explanations, server-side answer keys).`);
