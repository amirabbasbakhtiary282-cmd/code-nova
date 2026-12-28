// Learning path engine — deterministic, explainable, no AI decisions.
//
// Curated paths are a small registry of real course sequences; every other
// conclusion (locked/available/next step) is derived from two facts only:
//   1. each course's prerequisites (content metadata),
//   2. the learner's completed-lesson counts + explicitly skipped courses
//      (lesson_progress + learning_profiles.skipped_course_slugs).
// A course is "satisfied" when completed (all its lessons done) or explicitly
// marked "I know this". Skipping unlocks prerequisites but never grants XP or
// marks the course complete anywhere else in the product.
//
// Pure functions are unit-tested; the server assembly (buildLearningPathView)
// is the only DB-touching part.
import type { Course } from "@/types";
import { listCatalogCourses } from "@/server/services/course-catalog";
import { getRepositories } from "@/server/repositories";
import { LEARNING_PATHS, type LearningPathDefinition } from "@/lib/learning-shared";

export { LEARNING_PATHS, getLearningPath, type LearningPathDefinition } from "@/lib/learning-shared";

/* --------------------------- pure path engine --------------------------- */

export type PathNodeState = "completed" | "skipped" | "in_progress" | "available" | "locked";

export interface PathNodeInput {
  slug: string;
  title: string;
  level: string;
  lessonCount: number;
  prerequisiteCourseSlugs: string[];
  durationMinutes: number;
}

export interface PathNode {
  slug: string;
  title: string;
  level: string;
  durationMinutes: number;
  state: PathNodeState;
  completedLessons: number;
  totalLessons: number;
  percent: number;
  /** Persian, human-readable justification (why locked / why next). */
  reason: string;
  /** Slugs of prerequisite courses that are not yet satisfied. */
  missingPrereqs: string[];
}

export interface PathProgress {
  definition: LearningPathDefinition;
  nodes: PathNode[];
  completedCount: number;
  totalCount: number;
  /** 0–100, completed (not skipped) share of path courses, by lessons. */
  percent: number;
  /** First node worth doing next: an in-progress course, else the first available one. */
  nextNode: PathNode | null;
}

const SATISFIED: ReadonlySet<PathNodeState> = new Set(["completed", "skipped"]);

export function computePathProgress(
  definition: LearningPathDefinition,
  coursesBySlug: Map<string, PathNodeInput>,
  completedByCourse: Map<string, number>,
  skippedCourseSlugs: ReadonlySet<string>,
): PathProgress {
  const states = new Map<string, PathNodeState>();
  const missingBySlug = new Map<string, string[]>();

  // Resolve state per course with memoization; a prerequisite cycle can never
  // be satisfied (fail closed) instead of looping forever.
  const resolve = (slug: string, stack: ReadonlySet<string>): PathNodeState => {
    const cached = states.get(slug);
    if (cached) return cached;
    const input = coursesBySlug.get(slug);
    const completed = completedByCourse.get(slug) ?? 0;
    const total = input?.lessonCount ?? 0;

    if (input && total > 0 && completed >= total) {
      states.set(slug, "completed");
      return "completed";
    }
    if (skippedCourseSlugs.has(slug)) {
      states.set(slug, "skipped");
      return "skipped";
    }
    if (stack.has(slug)) {
      // Cycle: treat as unsatisfied and report every member as locked.
      states.set(slug, "locked");
      missingBySlug.set(slug, [slug]);
      return "locked";
    }
    const missing: string[] = [];
    if (input) {
      for (const prereq of input.prerequisiteCourseSlugs) {
        if (!SATISFIED.has(resolve(prereq, new Set(stack).add(slug)))) missing.push(prereq);
      }
    }
    missingBySlug.set(slug, missing);
    const state: PathNodeState = missing.length > 0 ? "locked" : completed > 0 ? "in_progress" : "available";
    states.set(slug, state);
    return state;
  };

  const nodes: PathNode[] = [];
  for (const slug of definition.courseSlugs) {
    const input = coursesBySlug.get(slug);
    if (!input) continue; // a course dropped from the catalog is skipped, never crashes the path
    const state = resolve(slug, new Set());
    const completed = completedByCourse.get(slug) ?? 0;
    const total = input.lessonCount;
    const missing = missingBySlug.get(slug) ?? [];
    nodes.push({
      slug: input.slug,
      title: input.title,
      level: input.level,
      durationMinutes: input.durationMinutes,
      state,
      completedLessons: state === "skipped" ? 0 : completed,
      totalLessons: total,
      percent: state === "skipped" ? 100 : total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0,
      reason: reasonFor(state, missing, input.title),
      missingPrereqs: missing,
    });
  }

  const lessonTotals = nodes.reduce(
    (acc, node) => ({ done: acc.done + (node.state === "completed" || node.state === "in_progress" ? node.completedLessons : node.state === "skipped" ? node.totalLessons : 0), total: acc.total + node.totalLessons }),
    { done: 0, total: 0 },
  );
  const inProgressOrCompleted = nodes.filter((node) => node.state === "completed" || node.state === "skipped").length;
  const nextNode = nodes.find((node) => node.state === "in_progress") ?? nodes.find((node) => node.state === "available") ?? null;

  return {
    definition,
    nodes,
    completedCount: inProgressOrCompleted,
    totalCount: nodes.length,
    percent: lessonTotals.total > 0 ? Math.round((lessonTotals.done / lessonTotals.total) * 100) : 0,
    nextNode,
  };
}

function reasonFor(state: PathNodeState, missing: string[], title: string): string {
  switch (state) {
    case "completed":
      return "تکمیل‌شده — همه‌ی درس‌ها را تمام کرده‌ای.";
    case "skipped":
      return "توسط خودت رد شده («این را بلدم») — پیش‌نیاز بقیه‌ی دوره‌ها محسوب می‌شود.";
    case "in_progress":
      return "در حال یادگیری — ادامه بده تا پیش‌نیاز دوره‌های بعدی آزاد شود.";
    case "available":
      return "آماده‌ی شروع — پیش‌نیازهایش تکمیل شده‌اند.";
    case "locked":
      return missing.length > 0 ? `قفل است — ابتدا ${missing.map((slug) => `«${slug}»`).join(" و ")} را تکمیل یا رد کن.` : "قفل است — پیش‌نیازهایش تکمیل نشده‌اند.";
  }
}

/* --------------------- server-side assembly (DB) --------------------- */

export interface LearningPathView {
  paths: PathProgress[];
  /** The path the dashboard/suggestions use: the user's activePath, else the path with most progress. */
  primaryPath: PathProgress | null;
  skippedCourseSlugs: string[];
  onboardingState: "pending" | "completed" | "skipped";
}

export async function buildLearningPathView(userId: number): Promise<LearningPathView> {
  const [catalog, completions, profile] = await Promise.all([
    listCatalogCourses(),
    getRepositories().learning.getCompletedLessonsByCourse(userId),
    getRepositories().learning.getLearningProfile(userId),
  ]);
  const coursesBySlug = new Map<string, PathNodeInput>(
    catalog.map((course: Course) => [
      course.slug,
      {
        slug: course.slug,
        title: course.title,
        level: course.level,
        lessonCount: course.lessonCount,
        prerequisiteCourseSlugs: course.prerequisiteCourseSlugs,
        durationMinutes: course.durationMinutes,
      },
    ]),
  );
  const completedByCourse = new Map(completions.map((row) => [row.courseSlug, row.completed]));
  const skipped = new Set(profile?.skippedCourseSlugs ?? []);
  const paths = LEARNING_PATHS.map((definition) => computePathProgress(definition, coursesBySlug, completedByCourse, skipped));
  const primarySlug = profile?.activePath && LEARNING_PATHS.some((path) => path.slug === profile.activePath) ? profile.activePath : null;
  const primaryPath = primarySlug
    ? (paths.find((path) => path.definition.slug === primarySlug) ?? null)
    : (paths.reduce<PathProgress | null>(
        (best, path) => (best === null || path.percent > best.percent ? path : best),
        null,
      ));
  return {
    paths,
    primaryPath,
    skippedCourseSlugs: Array.from(skipped),
    onboardingState: profile?.onboardingState ?? "pending",
  };
}
