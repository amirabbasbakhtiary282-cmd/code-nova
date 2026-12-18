import type { BrowserRunnerLanguage, CodeLanguage, Course, Lesson, LessonExercise } from "@/types";
import { courses } from "./courses";
import { algorithmsLessons } from "./algorithms";
import { cssFundamentalsLessons } from "./css-fundamentals";
import { gitGithubLessons } from "./git-github";
import { htmlBasicsLessons } from "./html-basics";
import { javascriptLessons } from "./js-intro";
import { nodeLessons } from "./nodejs";
import { pythonLessons } from "./python";
import { reactLessons } from "./react";
import { sqlLessons } from "./sql";
import { typescriptLessons } from "./typescript";

export type CourseSlug = (typeof courses)[number]["slug"];

/** One authoritative, typed mapping for course detail and lesson routes. */
export const lessonsByCourse = {
  "html-basics": htmlBasicsLessons,
  "css-fundamentals": cssFundamentalsLessons,
  "js-intro": javascriptLessons,
  react: reactLessons,
  "git-github": gitGithubLessons,
  typescript: typescriptLessons,
  nodejs: nodeLessons,
  python: pythonLessons,
  sql: sqlLessons,
  algorithms: algorithmsLessons,
} satisfies Record<CourseSlug, Lesson[]>;

export {
  algorithmsLessons,
  cssFundamentalsLessons,
  gitGithubLessons,
  htmlBasicsLessons,
  javascriptLessons,
  nodeLessons,
  pythonLessons,
  reactLessons,
  sqlLessons,
  typescriptLessons,
};
export type { Lesson, LessonExercise };

/** Every lesson has a fixed pair of structured exercises. */
export function exercisesOf(lesson: Lesson): LessonExercise[] {
  return lesson.exercises;
}

/** Resolve route parameters without trusting arbitrary strings as map keys. */
export function getLessonsForCourse(courseSlug: string): Lesson[] | undefined {
  if (!Object.prototype.hasOwnProperty.call(lessonsByCourse, courseSlug)) return undefined;
  const key = courseSlug as keyof typeof lessonsByCourse;
  return lessonsByCourse[key];
}

/**
 * Stable slug shared by lesson pages, the lab, progress storage and the seed.
 * The first exercise keeps the historical `${courseSlug}-${lessonSlug}` value;
 * later exercises receive a numeric suffix so existing links/progress survive.
 */
export function exerciseSlugFor(courseSlug: string, lessonSlug: string, index: number): string {
  return index === 0 ? `${courseSlug}-${lessonSlug}` : `${courseSlug}-${lessonSlug}-${index + 1}`;
}

export interface LessonExerciseItem {
  id: string;
  courseSlug: CourseSlug;
  lessonSlug: string;
  slug: string;
  title: string;
  description: string;
  language: CodeLanguage;
  level: "beginner" | "intermediate";
  runnerAvailable: boolean;
  starterCode: string;
  expectedHint: string;
  steps: LessonExercise["steps"];
  hint?: string;
  difficulty: "easy" | "challenge";
}

export function exerciseHrefFor(exercise: Pick<LessonExerciseItem, "runnerAvailable" | "slug" | "courseSlug" | "lessonSlug">): string {
  if (exercise.runnerAvailable) return `/lab?exercise=${encodeURIComponent(exercise.slug)}`;
  return `/learn/${exercise.courseSlug}/${exercise.lessonSlug}#${encodeURIComponent(exercise.slug)}`;
}

const courseBySlug = new Map<string, Course>(courses.map((course) => [course.slug, course]));

export const lessonExercises: LessonExerciseItem[] = Object.entries(lessonsByCourse).flatMap(
  ([courseSlug, lessons]) =>
    lessons.flatMap((lesson) => {
      const course = courseBySlug.get(courseSlug as CourseSlug);
      if (!course) return [];
      return exercisesOf(lesson).map((exercise, index) => {
        const slug = exerciseSlugFor(course.slug, lesson.slug, index);
        const language = lesson.codeExample.language;
        const runnerAvailable =
          course.runnerAvailability === "browser" &&
          (language === "html" || language === "css" || language === "javascript");

        return {
          id: `${slug}-exercise`,
          courseSlug: course.slug,
          lessonSlug: lesson.slug,
          slug,
          title: exercise.title,
          description: exercise.description,
          language,
          level: exercise.difficulty === "easy" ? "beginner" : "intermediate",
          runnerAvailable,
          starterCode: exercise.starterCode,
          expectedHint: exercise.expectedHint,
          steps: exercise.steps,
          hint: exercise.hint,
          difficulty: exercise.difficulty,
        } satisfies LessonExerciseItem;
      });
    }),
);

export function isBrowserRunnerLanguage(language: CodeLanguage): language is BrowserRunnerLanguage {
  return language === "html" || language === "css" || language === "javascript";
}
