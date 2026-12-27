"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { syncExerciseComplete, syncLessonComplete } from "@/features/progress/actions";
import {
  deleteNote,
  getNote,
  getProgress,
  getEmptyProgress,
  isBookmarked,
  markExerciseComplete,
  markLessonComplete,
  markLessonStarted,
  recordQuizAttempt,
  saveNote,
  subscribeProgress,
  toggleBookmark,
} from "@/features/progress/storage";
import { deleteNoteAction, saveNoteAction, toggleBookmarkAction } from "@/features/personal/actions";
import type { StoredLessonNote, StoredQuizAttempt } from "@/features/progress/types";
import type { BookmarkKind } from "@/types";
import type { UserProgress } from "@/features/progress/types";

function useProgressStore(): { progress: UserProgress; userId: string | null } {
  const { data: session, status } = useSession();
  const userId = status === "authenticated" && session?.user?.id ? String(session.user.id) : null;

  const subscribe = useCallback((callback: () => void) => subscribeProgress(callback, userId), [userId]);
  const getSnapshot = useCallback(() => getProgress(userId), [userId]);
  const getServerSnapshot = useCallback(() => getEmptyProgress(), []);
  const progress = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return { progress, userId };
}

/**
 * Local-first completion with server sync for logged-in users.
 * Guests use the anonymous local store; authenticated progress is kept in a
 * per-user store and mirrored to the server. Failures never revert local data.
 */
function completeLesson(courseSlug: string, lessonSlug: string, userId: string | null) {
  markLessonComplete(courseSlug, lessonSlug, userId);
  void syncLessonComplete(courseSlug, lessonSlug).catch((error) => {
    console.warn("[progress] server sync unavailable (kept locally):", error);
  });
}

function completeExercise(exerciseSlug: string, userId: string | null, code: string) {
  markExerciseComplete(exerciseSlug, userId);
  void syncExerciseComplete(exerciseSlug, code).catch((error) => {
    console.warn("[progress] server sync unavailable (kept locally):", error);
  });
}

export function useLessonProgress(courseSlug: string, lessonSlug: string) {
  const { progress, userId } = useProgressStore();
  const key = `${courseSlug}:${lessonSlug}`;
  const item = progress.lessons[key];

  return {
    completed: Boolean(item?.completed),
    completedAt: item?.completedAt,
    markComplete: () => completeLesson(courseSlug, lessonSlug, userId),
  };
}

export function useCourseProgress(courseSlug: string, lessonSlugs: string[]) {
  const { progress, userId } = useProgressStore();
  const lessons = progress.lessons;

  return useMemo(() => {
    const completedSet = new Set(
      lessonSlugs.filter((slug) => {
        const key = `${courseSlug}:${slug}`;
        return lessons[key]?.completed;
      }),
    );
    const totalLessons = lessonSlugs.length;
    const completedLessons = completedSet.size;

    return {
      courseSlug,
      completedLessons,
      totalLessons,
      percent: totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100),
      completedSet,
      markComplete: (lessonSlug: string) => completeLesson(courseSlug, lessonSlug, userId),
    };
  }, [courseSlug, lessonSlugs, lessons, userId]);
}

export function useExerciseProgress(exerciseSlug: string) {
  const { progress, userId } = useProgressStore();
  const item = exerciseSlug ? progress.exercises[exerciseSlug] : undefined;

  return {
    completed: Boolean(item?.completed),
    markComplete: (code: string) => {
      if (exerciseSlug) completeExercise(exerciseSlug, userId, code);
    },
  };
}

export function useUserProgress() {
  return useProgressStore().progress;
}

/** Marks the lesson as started (in-progress) the first time it is opened. */
export function useLessonStarted(courseSlug: string, lessonSlug: string) {
  const { userId } = useProgressStore();

  const start = useCallback(() => {
    markLessonStarted(courseSlug, lessonSlug, userId);
  }, [courseSlug, lessonSlug, userId]);

  return { start };
}

export function useQuizAttempts(courseSlug?: string, lessonSlug?: string, quizType?: "lesson" | "course") {
  const { progress } = useProgressStore();
  const attempts = useMemo(() => {
    const all = progress.quizAttempts ?? [];
    return all
      .filter(
        (attempt) =>
          (!courseSlug || attempt.courseSlug === courseSlug) &&
          (!lessonSlug || attempt.lessonSlug === lessonSlug) &&
          (!quizType || attempt.quizType === quizType),
      )
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [progress.quizAttempts, courseSlug, lessonSlug, quizType]);

  return attempts;
}

/** Stores a (server-)graded attempt in the local mirror for stats/history. */
export function useRecordQuizAttempt() {
  const { userId } = useProgressStore();

  return useCallback(
    (attempt: StoredQuizAttempt) => {
      recordQuizAttempt(attempt, userId);
    },
    [userId],
  );
}

export interface NoteState {
  note: StoredLessonNote | null;
  save: (body: string) => void;
  remove: () => void;
}

export function useLessonNote(courseSlug: string, lessonSlug: string): NoteState {
  const { progress, userId } = useProgressStore();
  const key = `${courseSlug}:${lessonSlug}`;
  const note = useMemo(
    () => (progress.notes ?? []).find((item) => `${item.courseSlug}:${item.lessonSlug}` === key) ?? null,
    [progress.notes, key],
  );

  const save = useCallback(
    (body: string) => {
      const saved = saveNote(courseSlug, lessonSlug, body, userId);
      if (saved) void saveNoteAction({ courseSlug, lessonSlug, body: saved.body }).catch(() => {});
    },
    [courseSlug, lessonSlug, userId],
  );

  const remove = useCallback(() => {
    deleteNote(courseSlug, lessonSlug, userId);
    void deleteNoteAction(courseSlug, lessonSlug).catch(() => {});
  }, [courseSlug, lessonSlug, userId]);

  return { note, save, remove };
}

export interface BookmarksState {
  bookmarked: boolean;
  favorited: boolean;
  toggleBookmark: () => void;
  toggleFavorite: () => void;
}

export function useLessonBookmarks(courseSlug: string, lessonSlug: string): BookmarksState {
  const { progress, userId } = useProgressStore();

  const isActive = useCallback(
    (kind: BookmarkKind) =>
      (progress.bookmarks ?? []).some(
        (item) => item.courseSlug === courseSlug && item.lessonSlug === lessonSlug && item.kind === kind,
      ),
    [progress.bookmarks, courseSlug, lessonSlug],
  );

  const toggle = useCallback(
    (kind: BookmarkKind) => () => {
      toggleBookmark(courseSlug, lessonSlug, kind, userId);
      void toggleBookmarkAction(courseSlug, lessonSlug, kind).catch(() => {});
    },
    [courseSlug, lessonSlug, userId],
  );

  return {
    bookmarked: isActive("bookmark"),
    favorited: isActive("favorite"),
    toggleBookmark: toggle("bookmark"),
    toggleFavorite: toggle("favorite"),
  };
}

export function useBookmarkedLessons(kind: BookmarkKind = "bookmark") {
  const { progress } = useProgressStore();
  return useMemo(
    () => (progress.bookmarks ?? []).filter((item) => item.kind === kind),
    [progress.bookmarks, kind],
  );
}

export { isBookmarked, getNote };
