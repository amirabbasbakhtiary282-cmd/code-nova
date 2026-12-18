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
