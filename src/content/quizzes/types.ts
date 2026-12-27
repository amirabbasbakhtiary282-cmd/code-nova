import type { QuizQuestion } from "@/types";

/** Quiz bank per course: a required quiz per lesson + one end-of-course final exam. */
export interface CourseQuizSet {
  courseSlug: string;
  /** Keyed by lesson slug — must exactly match the course's lessons. */
  lessonQuizzes: Record<string, QuizQuestion[]>;
  finalExam: QuizQuestion[];
}
