// Shared option lists for course language/level. Pure data — safe to import
// from both server and client bundles (no DB, no secrets).

export const COURSE_LANGUAGES = [
  "html", "css", "javascript", "typescript", "react", "nextjs", "git", "nodejs", "python", "sql", "algorithms",
] as const;
export type CourseLanguageOption = (typeof COURSE_LANGUAGES)[number];

export const COURSE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type CourseLevelOption = (typeof COURSE_LEVELS)[number];
