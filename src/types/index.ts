export type CourseLevel = "beginner" | "intermediate" | "advanced";

/**
 * Course content can be displayed for every language; only browser HTML, CSS,
 * and JavaScript currently have an executable CodeNova lab.
 */
export type CourseLanguage =
  | "html"
  | "css"
  | "javascript"
  | "react"
  | "git"
  | "typescript"
  | "nodejs"
  | "python"
  | "sql"
  | "algorithms";

export type CodeLanguage =
  | "html"
  | "css"
  | "javascript"
  | "jsx"
  | "typescript"
  | "tsx"
  | "shell"
  | "python"
  | "sql"
  | "json"
  | "text";

export type RunnerAvailability = "browser" | "display-only";
export type BrowserRunnerLanguage = Extract<CodeLanguage, "html" | "css" | "javascript">;

export interface FinalProject {
  title: string;
  brief: string;
  requirements: string[];
  deliverables: string[];
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  description: string;
  language: CourseLanguage;
  level: CourseLevel;
  lessonCount: number;
  durationMinutes: number;
  published: boolean;
  order: number;
  runnerAvailability: RunnerAvailability;
  prerequisiteCourseSlugs: string[];
  nextCourseSlug?: string;
  finalProject: FinalProject;
}

export interface LessonCodeExample {
  language: CodeLanguage;
  code: string;
  /** Short Persian caption shown above the example. */
  caption: string;
  /** Explains what to notice beyond the Persian line comments when needed. */
  explanation?: string;
  /** Plain-text result when the result can be proven from the code. */
  expectedOutput?: string;
  /** Complete HTML document for an HTML preview; retained for existing content. */
  outputPreview?: string;
  /** Fixture markup used to demonstrate a CSS/DOM example in the browser lab. */
  previewHtml?: string;
}

/** One practical exercise attached to a lesson. */
export interface LessonExercise {
  title: string;
  description: string;
  starterCode: string;
  expectedHint: string;
  /** Two or more incremental nudges; never the full answer. */
  steps: [string, string, ...string[]];
  /** Older lessons can keep an additional short hint while migrating. */
  hint?: string;
  difficulty: "easy" | "challenge";
}

/** A common beginner mistake: what it is, why it is wrong, and how to fix it. */
export interface CommonMistake {
  mistake: string;
  why: string;
  fix: string;
}

export interface Lesson {
  id: string;
  courseSlug: string;
  slug: string;
  title: string;
  order: number;
  durationMinutes: number;

  /** Why the concept matters in real projects. */
  whyItMatters: string;
  /** Explain the learner's starting point; first lessons may say there is none. */
  prerequisites: string;

  /** Main teaching body: Persian Markdown, concept-first and beginner friendly. */
  content: string;

  /** Each lesson carries two worked code examples with Persian comments. */
  codeExample: LessonCodeExample;
  secondCodeExample: LessonCodeExample;

  /** At least three mistakes with cause and correction. */
  mistakes: [CommonMistake, CommonMistake, CommonMistake, ...CommonMistake[]];
  /** At least four learner takeaways. */
  keyPoints: [string, string, string, string, ...string[]];

  /** Exactly one easy exercise followed by one combined challenge. */
  exercises: [LessonExercise, LessonExercise];

  /** Short recap and a preview of what follows. */
  summary: string;
  nextLessonHint: string;
  stuckHints: [string, string, ...string[]];

  /** Related review lesson. Omit relatedCourseSlug for a same-course link. */
  relatedLessonSlug: string;
  relatedCourseSlug?: string;
}

// ---------- Learning engine (Phase 3): quizzes, notes, bookmarks, XP ----------

export type QuizQuestionType = "single" | "multiple";
export type QuizType = "lesson" | "course";

/** Full question shape — server-side only. Never ship `correctOptionIds` to the client. */
export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  /** Persian topic label used for weak-point breakdown, e.g. «سلکتورها». */
  topic: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionIds: string[];
  explanation: string;
  points: number;
}

/** Answer-free question shape safe to send to the browser. */
export interface PublicQuizQuestion {
  id: string;
  type: QuizQuestionType;
  topic: string;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  points: number;
}

export interface QuizAnswerResult {
  questionId: string;
  topic: string;
  selectedOptionIds: string[];
  correct: boolean;
  pointsAwarded: number;
  points: number;
  correctOptionIds: string[];
  explanation: string;
}

export interface QuizGradingResult {
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  answers: QuizAnswerResult[];
  /** Topics in which at least one question was answered wrong. */
  weakTopics: string[];
}

/** Attempt as stored / returned to authorized clients. */
export interface QuizAttemptRecord {
  id: number | string;
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string;
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  createdAt: string;
  answers: QuizAnswerResult[];
}

export type LessonProgressStatus = "in_progress" | "completed";
export type BookmarkKind = "bookmark" | "favorite";

export interface LessonNoteRecord {
  courseSlug: string;
  lessonSlug: string;
  body: string;
  updatedAt: string;
}

export interface LessonBookmarkRecord {
  courseSlug: string;
  lessonSlug: string;
  kind: BookmarkKind;
  createdAt: string;
}
