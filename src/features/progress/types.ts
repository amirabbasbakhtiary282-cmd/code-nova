import type {
  BookmarkKind,
  LessonProgressStatus,
  QuizAnswerResult,
  QuizType,
} from "@/types";

export interface LessonProgress {
  courseSlug: string;
  lessonSlug: string;
  completed: boolean;
  /** Missing in legacy records — derive from `completed` when absent. */
  status?: LessonProgressStatus;
  completedAt?: string;
  /** Last activity — powers «ادامه یادگیری» and in-progress UI. */
  updatedAt?: string;
}

export interface ExerciseProgress {
  exerciseSlug: string;
  completed: boolean;
  completedAt?: string;
}

/** A graded quiz attempt stored client-side (guests) or mirrored from the server. */
export interface StoredQuizAttempt {
  /** Stable idempotency key generated client-side (uuid-ish). */
  clientKey?: string;
  quizType: QuizType;
  courseSlug: string;
  lessonSlug?: string;
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  answers: QuizAnswerResult[];
  createdAt: string;
}

export interface StoredLessonNote {
  courseSlug: string;
  lessonSlug: string;
  body: string;
  updatedAt: string;
}

export interface StoredLessonBookmark {
  courseSlug: string;
  lessonSlug: string;
  kind: BookmarkKind;
  createdAt: string;
}

export interface UserProgress {
  lessons: Record<string, LessonProgress>;
  exercises: Record<string, ExerciseProgress>;
  learningDays: string[];
  /** Guest quiz attempts / server-graded attempts mirrored locally. */
  quizAttempts?: StoredQuizAttempt[];
  notes?: StoredLessonNote[];
  bookmarks?: StoredLessonBookmark[];
  updatedAt?: string;
}

export interface CourseProgress {
  courseSlug: string;
  completedLessons: number;
  totalLessons: number;
  percent: number;
}
