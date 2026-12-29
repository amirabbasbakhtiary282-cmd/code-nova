import { describe, expect, it } from "vitest";
import {
  buildDailyMissions,
  getLastSevenLearningDays,
  rankExerciseSuggestions,
  type ExerciseSuggestionInput,
} from "@/features/gamification/missions";
import { localDayISO } from "@/lib/dates";
import type { UserProgress } from "@/features/progress/types";

// Local noon on a fixed day: converting local → ISO → local keeps the same
// calendar day in every timezone the test runner may use.
const NOW = new Date(2026, 11, 29, 12, 0, 0);
const TODAY = localDayISO(NOW);
const at = (hour: number) => new Date(2026, 11, 29, hour, 0, 0).toISOString();
const yesterday = (hour: number) => new Date(2026, 11, 28, hour, 0, 0).toISOString();

function emptyProgress(): UserProgress {
  return { lessons: {}, exercises: {}, learningDays: [] };
}

describe("buildDailyMissions", () => {
  it("starts every mission at zero for a new learner and recommends studying first", () => {
    const result = buildDailyMissions(emptyProgress(), NOW);
    expect(result.dateISO).toBe(TODAY);
    expect(result.completedCount).toBe(0);
    expect(result.recommended?.id).toBe("study-today");
    expect(result.missions).toHaveLength(5);
    expect(result.missions.every((mission) => mission.current === 0 && !mission.completed)).toBe(true);
  });

  it("completes missions only from activity recorded today (local time)", () => {
    const progress: UserProgress = {
      lessons: {
        "html-basics:what-is-html": {
          courseSlug: "html-basics",
          lessonSlug: "what-is-html",
          completed: true,
          completedAt: at(9),
          updatedAt: at(9),
        },
        "html-basics:tags": {
          courseSlug: "html-basics",
          lessonSlug: "tags",
          completed: true,
          completedAt: yesterday(9),
          updatedAt: yesterday(9),
        },
      },
      exercises: {
        "html-basics-what-is-html": {
          exerciseSlug: "html-basics-what-is-html",
          completed: true,
          completedAt: at(10),
        },
      },
      learningDays: [TODAY],
      quizAttempts: [
        {
          quizType: "lesson",
          courseSlug: "html-basics",
          lessonSlug: "what-is-html",
          score: 4,
          total: 4,
          percent: 100,
          passed: true,
          answers: [],
          createdAt: at(11),
        },
        {
          quizType: "lesson",
          courseSlug: "html-basics",
          lessonSlug: "tags",
          score: 4,
          total: 4,
          percent: 100,
          passed: true,
          answers: [],
          createdAt: yesterday(11),
        },
      ],
      notes: [{ courseSlug: "html-basics", lessonSlug: "what-is-html", body: "نکته", updatedAt: at(8) }],
    };

    const result = buildDailyMissions(progress, NOW, { nextLessonHref: "/learn/html-basics/links" });
    const byId = new Map(result.missions.map((mission) => [mission.id, mission]));
    // Exactly today's single lesson/exercise/quiz count — yesterday's do not leak in.
    expect(byId.get("lesson-today")?.current).toBe(1);
    expect(byId.get("exercise-today")?.completed).toBe(true);
    expect(byId.get("quiz-today")?.completed).toBe(true);
    expect(byId.get("study-today")?.completed).toBe(true);
    expect(byId.get("note-today")?.completed).toBe(true);
    expect(result.completedCount).toBe(5);
    expect(result.recommended).toBeNull();
    expect(byId.get("lesson-today")?.href).toBe("/learn/html-basics/links");
  });

  it("caps counts at one unit per mission so farming one activity cannot overflow the bar", () => {
    const progress: UserProgress = {
      ...emptyProgress(),
      learningDays: [TODAY, TODAY],
      notes: [
        { courseSlug: "html-basics", lessonSlug: "a", body: "x", updatedAt: at(8) },
        { courseSlug: "html-basics", lessonSlug: "b", body: "y", updatedAt: at(9) },
      ],
    };
    const note = buildDailyMissions(progress, NOW).missions.find((mission) => mission.id === "note-today");
    expect(note?.current).toBe(1);
    expect(note?.percent).toBe(100);
  });
});

describe("getLastSevenLearningDays", () => {
  it("returns seven slots ending today with studied flags from learningDays", () => {
    const sixDaysAgo = new Date(NOW);
    sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);
    const progress: UserProgress = {
      ...emptyProgress(),
      learningDays: [localDayISO(sixDaysAgo), TODAY],
    };
    const slots = getLastSevenLearningDays(progress, NOW);
    expect(slots).toHaveLength(7);
    expect(slots[0]?.studied).toBe(true);
    expect(slots[6]?.studied).toBe(true);
    expect(slots[6]?.isToday).toBe(true);
    expect(slots[3]?.studied).toBe(false);
  });
});

describe("rankExerciseSuggestions", () => {
  const exercises: ExerciseSuggestionInput[] = [
    { slug: "python-loops", title: "حلقه‌ها", courseSlug: "python", lessonSlug: "loops", runnerAvailable: false, difficulty: "easy" },
    { slug: "html-tags", title: "تگ‌ها", courseSlug: "html-basics", lessonSlug: "tags", runnerAvailable: true, difficulty: "easy" },
    { slug: "html-links", title: "لینک‌ها", courseSlug: "html-basics", lessonSlug: "links", runnerAvailable: true, difficulty: "challenge" },
    { slug: "css-flex", title: "فلکس", courseSlug: "css-fundamentals", lessonSlug: "flexbox", runnerAvailable: true, difficulty: "easy" },
  ];

  it("prioritises the focus course, then opened lessons, and skips completed exercises", () => {
    const progress: UserProgress = {
      lessons: {
        // css lesson opened (in progress) but its exercise is already done.
        "css-fundamentals:flexbox": { courseSlug: "css-fundamentals", lessonSlug: "flexbox", completed: false, updatedAt: at(8) },
      },
      exercises: {
        "css-flex": { exerciseSlug: "css-flex", completed: true, completedAt: at(9) },
      },
      learningDays: [TODAY],
    };

    const ranked = rankExerciseSuggestions(exercises, progress, "html-basics", 4);
    expect(ranked.map((item) => item.slug)).toEqual(["html-tags", "html-links", "python-loops"]);
  });

  it("boosts exercises from a course with a failed quiz attempt", () => {
    const progress: UserProgress = {
      ...emptyProgress(),
      quizAttempts: [
        {
          quizType: "lesson",
          courseSlug: "python",
          lessonSlug: "loops",
          score: 1,
          total: 4,
          percent: 25,
          passed: false,
          answers: [],
          createdAt: at(9),
        },
      ],
    };
    const ranked = rankExerciseSuggestions(exercises, progress, null, 2);
    expect(ranked[0]?.slug).toBe("python-loops");
  });
});
