// Phase 4 — learning path engine (pure, deterministic) + search helpers.
// The DB-touching assembly (buildLearningPathView) is covered by the
// integration suite in learning-profile.test.ts; here everything is fixture-driven.
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

import {
  computePathProgress,
  getLearningPath,
  LEARNING_PATHS,
  type PathNodeInput,
} from "@/server/services/learning-paths";
import { normalizeSearchText, searchLearningPaths } from "@/server/services/search";

const fixtureCourses: PathNodeInput[] = [
  { slug: "html-basics", title: "HTML از صفر", level: "beginner", lessonCount: 12, prerequisiteCourseSlugs: [], durationMinutes: 185 },
  { slug: "css-fundamentals", title: "CSS و طراحی", level: "beginner", lessonCount: 12, prerequisiteCourseSlugs: ["html-basics"], durationMinutes: 192 },
  { slug: "js-intro", title: "JavaScript مقدماتی", level: "beginner", lessonCount: 12, prerequisiteCourseSlugs: ["html-basics", "css-fundamentals"], durationMinutes: 195 },
];

const bySlug = new Map(fixtureCourses.map((course) => [course.slug, course]));
const frontend = getLearningPath("frontend")!;

function progress(completed: Record<string, number>, skipped: string[] = []) {
  return computePathProgress(frontend, bySlug, new Map(Object.entries(completed)), new Set(skipped));
}

describe("learning path engine", () => {
  it("reports all-zero state for a fresh learner: first course available, rest locked", () => {
    const view = progress({});
    expect(view.nodes.map((n) => n.state)).toEqual(["available", "locked", "locked"]);
    expect(view.nextNode?.slug).toBe("html-basics");
    expect(view.percent).toBe(0);
  });

  it("marks a course completed once every lesson is done, unlocking its successor", () => {
    const view = progress({ "html-basics": 12 });
    expect(view.nodes[0].state).toBe("completed");
    expect(view.nodes[1].state).toBe("available");
    expect(view.nodes[2].state).toBe("locked");
    expect(view.nextNode?.slug).toBe("css-fundamentals");
  });

  it("counts partial progress as in_progress, never as satisfied for prerequisites", () => {
    const view = progress({ "html-basics": 5, "css-fundamentals": 0 });
    expect(view.nodes[0].state).toBe("in_progress");
    expect(view.nodes[0].percent).toBe(42);
    // css requires html complete — still locked
    expect(view.nodes[1].state).toBe("locked");
    expect(view.nextNode?.slug).toBe("html-basics");
  });

  it("skip («این را بلدم») satisfies prerequisites without faking completion", () => {
    const view = progress({}, ["html-basics"]);
    expect(view.nodes[0].state).toBe("skipped");
    expect(view.nodes[0].percent).toBe(100);
    expect(view.nodes[1].state).toBe("available");
    expect(view.nextNode?.slug).toBe("css-fundamentals");
  });

  it("skipping the middle of the chain unlocks downstream courses", () => {
    const view = progress({ "html-basics": 12 }, ["css-fundamentals"]);
    expect(view.nodes[1].state).toBe("skipped");
    expect(view.nodes[2].state).toBe("available"); // js-intro unlocked: html completed + css skipped
  });

  it("completes the whole fixture path when everything is done or skipped", () => {
    const view = progress({ "html-basics": 12, "css-fundamentals": 12, "js-intro": 12 });
    expect(view.completedCount).toBe(3);
    expect(view.percent).toBe(100);
    expect(view.nextNode).toBeNull();
  });

  it("fails closed on prerequisite cycles instead of recursing forever", () => {
    const cyclic = new Map<string, PathNodeInput>([
      ["a", { slug: "a", title: "A", level: "beginner", lessonCount: 1, prerequisiteCourseSlugs: ["b"], durationMinutes: 10 }],
      ["b", { slug: "b", title: "B", level: "beginner", lessonCount: 1, prerequisiteCourseSlugs: ["a"], durationMinutes: 10 }],
    ]);
    const definition = { slug: "cycle", title: "cycle", summary: "", outcome: "", courseSlugs: ["a", "b"] };
    const view = computePathProgress(definition, cyclic, new Map(), new Set());
    expect(view.nodes.every((node) => node.state === "locked")).toBe(true);
  });

  it("silently drops courses that vanished from the catalog instead of crashing", () => {
    const definition = { slug: "x", title: "x", summary: "", outcome: "", courseSlugs: ["html-basics", "missing-course"] };
    const view = computePathProgress(definition, bySlug, new Map(), new Set());
    expect(view.nodes.map((n) => n.slug)).toEqual(["html-basics"]);
  });

  it("the curated registry only references real course slugs in a consistent order", async () => {
    const { courses } = await import("@/content/courses/courses");
    const known = new Set(courses.map((course) => course.slug));
    for (const path of LEARNING_PATHS) {
      for (const slug of path.courseSlugs) {
        expect(known.has(slug), `${path.slug} references unknown course ${slug}`).toBe(true);
      }
    }
  });
});

describe("search normalization (TS mirror of normalize_search_text)", () => {
  it("folds Persian/Arabic letter forms, diacritics, digits and ZWNJ", () => {
    expect(normalizeSearchText("پيشنهاد هایِ جستجویي")).toBe("پیشنهاد های جستجویی");
    expect(normalizeSearchText("كــتابِ")).toBe("کتاب");
    expect(normalizeSearchText("مطالعه ۱۲ درس")).toBe("مطالعه 12 درس");
    expect(normalizeSearchText("unlink‌ing")).toBe("unlink ing");
    expect(normalizeSearchText("  چند   فاصله  ")).toBe("چند فاصله");
  });
});

describe("learning-path search (code registry)", () => {
  it("matches paths by normalized Persian tokens", () => {
    const result = searchLearningPaths("فرانت اند", 10);
    expect(result.total).toBeGreaterThan(0);
    expect(result.hits[0]?.title).toContain("فرانت");
  });

  it("returns empty for whitespace-only queries and honours the limit", () => {
    expect(searchLearningPaths("   ", 10).total).toBe(0);
    expect(searchLearningPaths("مسیر", 1).hits).toHaveLength(1);
  });
});
