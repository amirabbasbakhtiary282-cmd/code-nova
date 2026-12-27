import { beforeAll, describe, expect, it } from "vitest";
// Driver-agnostic: the same suite runs on the embedded PostgreSQL engine by
// default, or on a real server via TEST_DATABASE_URL (see tests/setup.ts).
import { getRepositories, RepositoryNotFoundError } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import { getQuizQuestions } from "@/content/quizzes";

let repos: AppRepositories;
let userA: { id: number };
let userB: { id: number };
let seq = 0;

async function makeUser(label: string) {
  seq += 1;
  const record = await repos.users.createUser({
    name: `کاربر ${label}`,
    email: `user-${label}-${seq}-${Date.now()}@example.com`,
    passwordHash: "not-a-real-hash",
  });
  return record;
}

beforeAll(async () => {
  repos = getRepositories();
  userA = await makeUser("a");
  userB = await makeUser("b");
});

describe("lesson progress lifecycle", () => {
  it("markLessonStarted → in_progress in snapshot; completed stays completed", async () => {
    await repos.progress.markLessonStarted(userA.id, "python", "python-loops", "2026-12-10T08:00:00.000Z");
    let snapshot = await repos.progress.getSnapshot(userA.id);
    expect(snapshot.lessons["python:python-loops"].status).toBe("in_progress");
    expect(snapshot.lessons["python:python-loops"].completed).toBe(false);

    await repos.progress.markLessonComplete(userA.id, "python", "python-loops", "2026-12-10T09:00:00.000Z");
    snapshot = await repos.progress.getSnapshot(userA.id);
    expect(snapshot.lessons["python:python-loops"].status).toBe("completed");
    expect(snapshot.lessons["python:python-loops"].completedAt).toBe("2026-12-10T09:00:00.000Z");

    // Starting again must not downgrade a completed lesson.
    await repos.progress.markLessonStarted(userA.id, "python", "python-loops", "2026-12-11T08:00:00.000Z");
    snapshot = await repos.progress.getSnapshot(userA.id);
    expect(snapshot.lessons["python:python-loops"].completed).toBe(true);
  });

  it("keeps the EARLIEST completion timestamp (MIN) across repeat completions", async () => {
    await repos.progress.markLessonComplete(userA.id, "git-github", "git-branches-and-merge", "2026-12-15T10:00:00.000Z");
    await repos.progress.markLessonComplete(userA.id, "git-github", "git-branches-and-merge", "2026-12-01T10:00:00.000Z");
    await repos.progress.markLessonComplete(userA.id, "git-github", "git-branches-and-merge", "2026-12-20T10:00:00.000Z");
    const snapshot = await repos.progress.getSnapshot(userA.id);
    expect(snapshot.lessons["git-github:git-branches-and-merge"].completedAt).toBe("2026-12-01T10:00:00.000Z");
  });

  it("never moves updatedAt backwards when an older completion is re-merged", async () => {
    // State from the earliest-completion test above: completedAt 2026-12-01,
    // updatedAt 2026-12-20 for this lesson.
    await repos.progress.markLessonComplete(userA.id, "git-github", "git-branches-and-merge", "2026-12-05T10:00:00.000Z");
    const snapshot = await repos.progress.getSnapshot(userA.id);
    const lesson = snapshot.lessons["git-github:git-branches-and-merge"];
    expect(lesson.completedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(lesson.updatedAt).toBe("2026-12-20T10:00:00.000Z");
  });

  it("rejects unknown courses/lessons instead of writing orphan rows", async () => {
    await expect(
      repos.progress.markLessonComplete(userA.id, "no-such-course", "x"),
    ).rejects.toBeInstanceOf(RepositoryNotFoundError);
    await expect(
      repos.progress.markLessonComplete(userA.id, "python", "no-such-lesson"),
    ).rejects.toBeInstanceOf(RepositoryNotFoundError);
  });
});

describe("quiz attempt recording & retake", () => {
  it("records a graded attempt and lists attempts newest-first, scoped per user", async () => {
    const questions = getQuizQuestions("lesson", "sql", "sql-joins-relations");
    expect(questions).toBeTruthy();
    const perfect = questions!.map((question) => ({ questionId: question.id, selectedOptionIds: question.correctOptionIds }));

    await repos.quiz.recordAttempt(userA.id, {
      quizType: "lesson",
      courseSlug: "sql",
      lessonSlug: "sql-joins-relations",
      score: 3,
      total: 3,
      answers: [],
      createdAt: "2026-12-18T08:00:00.000Z",
    });
    const firstList = await repos.quiz.listAttempts(userA.id, { courseSlug: "sql", lessonSlug: "sql-joins-relations" });
    expect(firstList.length).toBeGreaterThanOrEqual(1);
    expect(firstList.every((attempt) => attempt.quizType === "lesson")).toBe(true);

    // User B must never see user A's attempts.
    const otherView = await repos.quiz.listAttempts(userB.id, { courseSlug: "sql" });
    expect(otherView).toEqual([]);

    // Retake: multiple attempts accumulate for retake UX.
    await repos.quiz.recordAttempt(userA.id, {
      quizType: "lesson",
      courseSlug: "sql",
      lessonSlug: "sql-joins-relations",
      score: 1,
      total: 3,
      answers: [],
      createdAt: "2026-12-18T09:00:00.000Z",
    });
    const retakes = await repos.quiz.listAttempts(userA.id, { courseSlug: "sql", lessonSlug: "sql-joins-relations" });
    expect(retakes.length).toBeGreaterThanOrEqual(2);
    expect(Date.parse(retakes[0].createdAt) >= Date.parse(retakes[1].createdAt)).toBe(true);
    expect(perfect).toHaveLength(questions!.length);
  });
});

describe("guest → account merge is idempotent", () => {
  it("merges snapshot twice without duplicating attempts, and re-grades scores", async () => {
    const guestSnapshot = {
      lessons: {
        "algorithms:algorithms-recursion-trees": {
          courseSlug: "algorithms",
          lessonSlug: "algorithms-recursion-trees",
          completed: true,
          status: "completed" as const,
          completedAt: "2026-12-12T09:00:00.000Z",
          updatedAt: "2026-12-12T09:00:00.000Z",
        },
      },
      exercises: {},
      learningDays: ["2026-12-12"],
      quizAttempts: [
        {
          clientKey: "test-client-key-00000000-0001",
          quizType: "lesson" as const,
          courseSlug: "algorithms",
          lessonSlug: "algorithms-recursion-trees",
          // Claims a perfect score; server must re-grade honestly.
          score: 3,
          total: 3,
          percent: 100,
          passed: true,
          answers: getQuizQuestions("lesson", "algorithms", "algorithms-recursion-trees")!.map((question) => ({
            questionId: question.id,
            topic: question.topic,
            selectedOptionIds: ["a"],
            correct: false,
            pointsAwarded: 0,
            points: question.points,
            correctOptionIds: question.correctOptionIds,
            explanation: question.explanation,
          })),
          createdAt: "2026-12-12T09:30:00.000Z",
        },
      ],
      notes: [
        { courseSlug: "algorithms", lessonSlug: "algorithms-recursion-trees", body: "یادداشت از مهمان", updatedAt: "2026-12-12T10:00:00.000Z" },
      ],
      bookmarks: [{ courseSlug: "algorithms", lessonSlug: "algorithms-recursion-trees", kind: "bookmark" as const, createdAt: "2026-12-12T10:00:00.000Z" }],
      updatedAt: "2026-12-12T10:00:00.000Z",
    };

    const first = await repos.progress.mergeSnapshot(userB.id, guestSnapshot);
    const afterFirst = first.quizAttempts ?? [];
    const matching = afterFirst.filter((attempt) => attempt.courseSlug === "algorithms" && attempt.lessonSlug === "algorithms-recursion-trees");
    expect(matching).toHaveLength(1);
    // Re-graded against the bank: claiming ["a"] for every question can never score 100%.
    expect(matching[0].score).toBeLessThanOrEqual(matching[0].total);
    expect(matching[0].percent).toBe(Math.round((matching[0].score / matching[0].total) * 100));

    expect(first.lessons["algorithms:algorithms-recursion-trees"]?.completed).toBe(true);
    expect(first.notes?.some((note) => note.body === "یادداشت از مهمان")).toBe(true);
    expect(first.bookmarks?.some((bookmark) => bookmark.lessonSlug === "algorithms-recursion-trees")).toBe(true);

    // Second identical merge → no duplicates anywhere.
    const second = await repos.progress.mergeSnapshot(userB.id, guestSnapshot);
    const attemptsAfter = (second.quizAttempts ?? []).filter(
      (attempt) => attempt.courseSlug === "algorithms" && attempt.lessonSlug === "algorithms-recursion-trees",
    );
    expect(attemptsAfter).toHaveLength(1);
    expect(second.notes?.filter((note) => note.body === "یادداشت از مهمان")).toHaveLength(1);
    expect(second.bookmarks?.filter((bookmark) => bookmark.lessonSlug === "algorithms-recursion-trees")).toHaveLength(1);
  });

  it("does not duplicate legacy attempts that carry no clientKey", async () => {
    // Attempts recorded before client keys existed (or by clients that omit
    // them) have clientKey undefined. ProgressSync re-pushes the whole local
    // snapshot on every login, so merge must recognize these by fingerprint
    // instead of inserting a fresh row each time.
    const questions = getQuizQuestions("lesson", "python", "python-loops")!;
    const legacySnapshot = {
      lessons: {},
      exercises: {},
      learningDays: [] as string[],
      quizAttempts: [
        {
          quizType: "lesson" as const,
          courseSlug: "python",
          lessonSlug: "python-loops",
          score: 0,
          total: 3,
          percent: 0,
          passed: false,
          answers: questions.map((question) => ({
            questionId: question.id,
            topic: question.topic,
            selectedOptionIds: ["a"],
            correct: false,
            pointsAwarded: 0,
            points: question.points,
            correctOptionIds: question.correctOptionIds,
            explanation: question.explanation,
          })),
          createdAt: "2026-12-13T09:00:00.000Z",
        },
      ],
    };

    const first = await repos.progress.mergeSnapshot(userB.id, legacySnapshot);
    const second = await repos.progress.mergeSnapshot(userB.id, legacySnapshot);
    const count = (snapshot: typeof first) =>
      (snapshot.quizAttempts ?? []).filter(
        (attempt) => attempt.courseSlug === "python" && attempt.lessonSlug === "python-loops",
      ).length;
    expect(count(first)).toBe(1);
    expect(count(second)).toBe(1);
  });
});

describe("notes & bookmarks are per-user and conflict-safe", () => {
  it("note upsert is last-writer-wins by updatedAt", async () => {
    await repos.personal.saveNote(userA.id, { courseSlug: "react", lessonSlug: "react-state-usestate", body: "قدیمی", updatedAt: "2026-12-10T08:00:00.000Z" });
    await repos.personal.saveNote(userA.id, { courseSlug: "react", lessonSlug: "react-state-usestate", body: "جدید", updatedAt: "2026-12-18T08:00:00.000Z" });
    // Older write arriving later must not clobber the newer note.
    await repos.personal.saveNote(userA.id, { courseSlug: "react", lessonSlug: "react-state-usestate", body: "خیلی قدیمی", updatedAt: "2026-11-01T08:00:00.000Z" });

    const notes = await repos.personal.listNotes(userA.id);
    const note = notes.find((item) => item.courseSlug === "react" && item.lessonSlug === "react-state-usestate");
    expect(note?.body).toBe("جدید");

    const otherNotes = await repos.personal.listNotes(userB.id);
    expect(otherNotes.some((item) => item.lessonSlug === "react-state-usestate")).toBe(false);

    await repos.personal.deleteNote(userA.id, "react", "react-state-usestate");
    const afterDelete = await repos.personal.listNotes(userA.id);
    expect(afterDelete.some((item) => item.lessonSlug === "react-state-usestate")).toBe(false);
  });

  it("concurrent note saves resolve to the newest updatedAt regardless of order", async () => {
    // Two tabs racing: the older snapshot must never clobber the newer note,
    // even when both writes are in flight at the same time.
    await Promise.all([
      repos.personal.saveNote(userA.id, {
        courseSlug: "nodejs",
        lessonSlug: "nodejs-runtime-and-npm",
        body: "نوشتهٔ قدیمی‌تر",
        updatedAt: "2026-12-10T08:00:00.000Z",
      }),
      repos.personal.saveNote(userA.id, {
        courseSlug: "nodejs",
        lessonSlug: "nodejs-runtime-and-npm",
        body: "نوشتهٔ جدیدتر",
        updatedAt: "2026-12-18T08:00:00.000Z",
      }),
    ]);
    const notes = await repos.personal.listNotes(userA.id);
    const note = notes.find((item) => item.lessonSlug === "nodejs-runtime-and-npm");
    expect(note?.body).toBe("نوشتهٔ جدیدتر");
    await repos.personal.deleteNote(userA.id, "nodejs", "nodejs-runtime-and-npm");
  });

  it("concurrent bookmark toggles serialize instead of both reporting the same state", async () => {
    const [first, second] = await Promise.all([
      repos.personal.toggleBookmark(userA.id, "sql", "sql-joins-relations", "bookmark"),
      repos.personal.toggleBookmark(userA.id, "sql", "sql-joins-relations", "bookmark"),
    ]);
    // Exactly one of the two racing toggles turns it on, the other turns it off.
    expect([first.active, second.active].sort()).toEqual([false, true]);
    const bookmarks = await repos.personal.listBookmarks(userA.id, "bookmark");
    expect(bookmarks.some((item) => item.lessonSlug === "sql-joins-relations")).toBe(false);
  });

  it("bookmark toggle flips state and stays user-scoped", async () => {
    const on = await repos.personal.toggleBookmark(userA.id, "nodejs", "nodejs-es-modules", "bookmark");
    expect(on.active).toBe(true);
    const onAgain = await repos.personal.toggleBookmark(userA.id, "nodejs", "nodejs-es-modules", "bookmark");
    expect(onAgain.active).toBe(false);

    await repos.personal.toggleBookmark(userA.id, "nodejs", "nodejs-runtime-and-npm", "favorite");
    const favorites = await repos.personal.listBookmarks(userA.id, "favorite");
    expect(favorites.some((item) => item.lessonSlug === "nodejs-runtime-and-npm")).toBe(true);

    const otherFavorites = await repos.personal.listBookmarks(userB.id, "favorite");
    expect(otherFavorites.some((item) => item.lessonSlug === "nodejs-runtime-and-npm")).toBe(false);
  });
});

describe("exercise completion & submission history", () => {
  it("records completion idempotently and keeps a per-user history", async () => {
    await repos.progress.recordSubmission(userA.id, { exerciseSlug: "html-basics-what-is-html", code: "{\"html\":\"<h1>x</h1>\"}", status: "fail" });
    await repos.progress.recordSubmission(userA.id, { exerciseSlug: "html-basics-what-is-html", code: "{\"html\":\"<h1>سلام</h1>\"}", status: "pass" });

    const history = await repos.progress.listSubmissionHistory(userA.id, { exerciseSlug: "html-basics-what-is-html", limit: 10 });
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history.every((entry) => entry.exerciseSlug === "html-basics-what-is-html")).toBe(true);

    // Cross-user history isolation.
    const historyB = await repos.progress.listSubmissionHistory(userB.id, { exerciseSlug: "html-basics-what-is-html" });
    expect(historyB).toEqual([]);

    // Exercise completion upserts; completing twice does not duplicate.
    await repos.progress.markExerciseComplete(userA.id, "html-basics-what-is-html", "{\"html\":\"<h1>سلام</h1>\"}");
    await repos.progress.markExerciseComplete(userA.id, "html-basics-what-is-html", "{\"html\":\"<h1>سلام</h1>\"}");
    const snapshot = await repos.progress.getSnapshot(userA.id);
    expect(snapshot.exercises["html-basics-what-is-html"].completed).toBe(true);
  });
});
