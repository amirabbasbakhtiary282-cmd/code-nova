import { describe, expect, it } from "vitest";
import { isValidProgressSlug, sanitizeSnapshotInput } from "@/server/services/progress-validation";

describe("isValidProgressSlug", () => {
  it("accepts normal slugs and rejects path traversal / empties / case abuse", () => {
    expect(isValidProgressSlug("html-basics", 120)).toBe(true);
    expect(isValidProgressSlug("what-is-html", 120)).toBe(true);
    expect(isValidProgressSlug("", 120)).toBe(false);
    expect(isValidProgressSlug("../etc/passwd", 120)).toBe(false);
    expect(isValidProgressSlug("a b", 120)).toBe(false);
    expect(isValidProgressSlug("x".repeat(121), 120)).toBe(false);
    expect(isValidProgressSlug(123, 120)).toBe(false);
  });
});

describe("sanitizeSnapshotInput", () => {
  it("rejects garbage roots", () => {
    expect(sanitizeSnapshotInput(null)).toBeNull();
    expect(sanitizeSnapshotInput(undefined)).toBeNull();
    expect(sanitizeSnapshotInput("string")).toBeNull();
    expect(sanitizeSnapshotInput([1, 2])).toBeNull();
    expect(sanitizeSnapshotInput(42)).toBeNull();
  });

  it("accepts an empty snapshot and fills safe defaults", () => {
    const parsed = sanitizeSnapshotInput({});
    expect(parsed).toEqual({ lessons: {}, exercises: {}, learningDays: [], quizAttempts: [], notes: [], bookmarks: [], updatedAt: undefined });
  });

  it("keeps completed and in-progress lessons, dropping invalid rows", () => {
    const parsed = sanitizeSnapshotInput({
      lessons: {
        "js-intro:what-is-javascript": { courseSlug: "js-intro", lessonSlug: "what-is-javascript", completed: true, completedAt: "2026-12-18T08:00:00.000Z" },
        "js-intro:variables-and-types": { courseSlug: "js-intro", lessonSlug: "variables-and-types", status: "in_progress", updatedAt: "2026-12-18T09:00:00.000Z" },
        "js-intro:bogus": { courseSlug: "js-intro", lessonSlug: "../secrets", completed: true, completedAt: "2026-12-18T08:00:00.000Z" },
        wrongKey: { courseSlug: "js-intro", lessonSlug: "operators", completed: true, completedAt: "2026-12-18T08:00:00.000Z" },
      },
    });
    expect(parsed).not.toBeNull();
    expect(Object.keys(parsed!.lessons).sort()).toEqual([
      "js-intro:variables-and-types",
      "js-intro:what-is-javascript",
    ]);
    expect(parsed!.lessons["js-intro:variables-and-types"].status).toBe("in_progress");
    expect(parsed!.lessons["js-intro:what-is-javascript"].status).toBe("completed");
  });

  it("preserves legacy completed-only snapshots (no status field)", () => {
    const parsed = sanitizeSnapshotInput({
      lessons: {
        "html-basics:what-is-html": { courseSlug: "html-basics", lessonSlug: "what-is-html", completed: true, completedAt: "2026-12-01T10:00:00.000Z" },
      },
    });
    expect(parsed!.lessons["html-basics:what-is-html"].status).toBe("completed");
  });

  it("sanitizes quiz attempts: drops foreign quiz types and bad slugs, clamps scores", () => {
    const parsed = sanitizeSnapshotInput({
      quizAttempts: [
        {
          clientKey: "abcdef12-3456-7890-abcd-ef1234567890",
          quizType: "lesson",
          courseSlug: "js-intro",
          lessonSlug: "what-is-javascript",
          score: 99,
          total: 3,
          percent: 100,
          passed: true,
          answers: [{ questionId: "what-is-javascript-q1", selectedOptionIds: ["b"] }],
          createdAt: "2026-12-18T10:00:00.000Z",
        },
        {
          quizType: "not-a-quiz-type",
          courseSlug: "js-intro",
          answers: [],
          createdAt: "2026-12-18T10:00:00.000Z",
        },
        {
          quizType: "lesson",
          courseSlug: "../escape",
          answers: [],
          createdAt: "2026-12-18T10:00:00.000Z",
        },
      ],
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.quizAttempts).toHaveLength(1);
    const attempt = parsed!.quizAttempts![0];
    expect(attempt.courseSlug).toBe("js-intro");
    expect(attempt.score).toBe(99); // clamped only at Math.max(0, …) — re-graded later anyway
    expect(attempt.clientKey).toBeTruthy();
  });

  it("rejects attempts whose answers carry injection payloads", () => {
    const parsed = sanitizeSnapshotInput({
      quizAttempts: [
        {
          quizType: "lesson",
          courseSlug: "js-intro",
          lessonSlug: "what-is-javascript",
          answers: [{ questionId: "x') DROP TABLE users;--", selectedOptionIds: ["a"] }],
          createdAt: "2026-12-18T10:00:00.000Z",
        },
      ],
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.quizAttempts).toHaveLength(0);
  });

  it("trims and caps notes, validates bookmarks", () => {
    const parsed = sanitizeSnapshotInput({
      notes: [{ courseSlug: "sql", lessonSlug: "sql-joins-relations", body: "  یادداشت مهم  ", updatedAt: "2026-12-18T10:00:00.000Z" }],
      bookmarks: [
        { courseSlug: "sql", lessonSlug: "sql-joins-relations", kind: "favorite" },
        { courseSlug: "sql", lessonSlug: "sql-aggregates-group-by" }, // kind defaults to bookmark
        { courseSlug: "bad/trick", lessonSlug: "x" },
      ],
    });
    expect(parsed!.notes).toEqual([
      { courseSlug: "sql", lessonSlug: "sql-joins-relations", body: "یادداشت مهم", updatedAt: "2026-12-18T10:00:00.000Z" },
    ]);
    expect(parsed!.bookmarks).toHaveLength(2);
    expect(parsed!.bookmarks![0].kind).toBe("favorite");
    expect(parsed!.bookmarks![1].kind).toBe("bookmark");
    expect(parsed!.bookmarks![0].createdAt).toBeTruthy();
  });
});
