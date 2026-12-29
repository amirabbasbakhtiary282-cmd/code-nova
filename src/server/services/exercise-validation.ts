import { isBrowserRunnerLanguage, lessonExercises } from "@/content/courses";
import { simpleCheck, type CodeBuffers } from "@/features/lab/exercise-check";
import { listPublicExercises } from "@/server/services/content-catalog";

export type ExerciseSubmissionCheck =
  | { ok: true }
  | { ok: false; reason: "unknown-exercise" | "invalid-code" | "failed-check" };

/**
 * Re-run the same lightweight check on the server instead of trusting a
 * client-side `passed` flag. This is still an educational heuristic, not a
 * secure judge; the sandboxed preview is not an execution boundary either.
 */
async function publishedExercises() {
  try {
    return await listPublicExercises();
  } catch (error) {
    // `listPublicExercises` is wrapped in Next's unstable_cache. Outside a
    // request/render scope (server-side unit/integration tests, background
    // jobs) that cache has no incremental cache to talk to and throws before
    // reaching the DB. Fall back to the bundled, file-derived catalogue —
    // the same fallback the projection itself uses when the DB is
    // unreachable — instead of failing the validator or trusting the client.
    console.error(
      "[exercise-validation] published catalogue unavailable — using bundled exercises",
      error instanceof Error ? error.name : "unknown",
    );
    return lessonExercises;
  }
}

export async function checkExerciseSubmission(exerciseSlug: string, rawCode: unknown): Promise<ExerciseSubmissionCheck> {
  // Only published, runner-enabled exercises can be checked — drafts and
  // unpublished rows are invisible to the server-side validator.
  const exercises = await publishedExercises();
  const exercise = exercises.find((item) => item.slug === exerciseSlug && item.runnerAvailable);
  if (!exercise || !isBrowserRunnerLanguage(exercise.language)) {
    return { ok: false, reason: "unknown-exercise" };
  }
  if (typeof rawCode !== "string" || rawCode.length === 0 || rawCode.length > 200_000) {
    return { ok: false, reason: "invalid-code" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawCode);
  } catch {
    return { ok: false, reason: "invalid-code" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "invalid-code" };
  }

  const candidate = parsed as Record<string, unknown>;
  if (["html", "css", "js"].some((key) => typeof candidate[key] !== "string")) {
    return { ok: false, reason: "invalid-code" };
  }
  const buffers = candidate as unknown as CodeBuffers;

  return simpleCheck(exercise.language, buffers, exercise.starterCode, exercise.slug)
    ? { ok: true }
    : { ok: false, reason: "failed-check" };
}
