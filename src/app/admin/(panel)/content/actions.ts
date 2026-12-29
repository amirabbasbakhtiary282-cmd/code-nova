"use server";

// Server Actions for the admin content studio (lessons & exercises).
//
// Security properties (each mirrors admin course management):
//  - every action starts with a server-side requireAdminPermission boundary;
//    lifecycle transitions additionally enforce the per-operation permission
//    (author tier `content:manage` vs reviewer tier `content:review`) inside
//    the service, against the verified session;
//  - the actor id comes from the verified session, never from the form;
//  - inputs are read by name from FormData and validated server-side
//    (slug pattern, allowlists, length caps, JSON shape for mistakes);
//  - the write, the pre-change content_revisions snapshot and the
//    audit_logs row commit atomically in the repository;
//  - the public content projection is revalidated by tag on every
//    successful mutation, so publication changes are visible immediately;
//  - errors map to safe Persian messages; internal details stay server-side.
import { revalidatePath, updateTag } from "next/cache";
import {
  ForbiddenError,
  requireAdminPermission,
  UnauthenticatedError,
} from "@/server/authz/session";
import {
  AdminContentInputError,
  AdminContentPermissionError,
  createExerciseDraft,
  createLessonDraft,
  restoreContentRevision,
  setExerciseStatus,
  setLessonStatus,
  updateExercise,
  updateLesson,
  type AdminContentOutcome,
} from "@/server/services/admin-content";
import { CONTENT_TAG } from "@/server/services/content-catalog";
import { getRepositories, RepositoryUnsupportedError } from "@/server/repositories";
import type { AdminActionState } from "@/components/admin/action-state";

const CONFIRM_REQUIRED = "عملیات تأیید نشده است.";

function failure(message: string): AdminActionState {
  return { status: "error", message };
}

async function mapError(error: unknown, operation: string): Promise<AdminActionState> {
  if (error instanceof UnauthenticatedError) {
    return failure("نشست شما معتبر نیست؛ دوباره وارد شوید.");
  }
  if (error instanceof ForbiddenError) {
    if (error.userId !== null) {
      await getRepositories()
        .audit.log(error.userId, "admin.access.denied", { operation })
        .catch(() => undefined);
    }
    return failure("دسترسی مدیریت ندارید.");
  }
  if (error instanceof AdminContentPermissionError) {
    return failure("دسترسی مدیریت ندارید.");
  }
  if (error instanceof AdminContentInputError || error instanceof RepositoryUnsupportedError) {
    return failure(error.message);
  }
  // Unexpected failure: the transaction was rolled back, so nothing changed.
  console.error("[admin-content] action failed", error instanceof Error ? error.name : "unknown");
  return failure("خطای داخلی رخ داد و تغییری ثبت نشد. دوباره تلاش کنید.");
}

function finish(outcome: AdminContentOutcome, paths: string[] = []): AdminActionState {
  if (!outcome.ok) return failure(outcome.message);
  // Server Action: expire the public projection immediately (read-your-own-writes).
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  revalidatePath("/admin/content/lessons");
  revalidatePath("/admin/content/exercises");
  revalidatePath("/exercises");
  revalidatePath("/lab");
  for (const path of paths) revalidatePath(path);
  return { status: "success", message: outcome.message };
}

function isConfirmed(formData: FormData): boolean {
  return formData.get("confirm") === "yes";
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function optionalText(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

function dotted(formData: FormData, prefix: string, names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of names) {
    const value = formData.get(`${prefix}.${name}`);
    if (typeof value === "string") out[`${prefix}.${name}`] = value;
  }
  return out;
}

const CODE_EXAMPLE_FIELDS = ["language", "code", "caption", "explanation", "expectedOutput", "outputPreview", "previewHtml"];

export async function createLessonDraftAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:content:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const courseSlug = text(formData, "courseSlug");
    const outcome = await createLessonDraft(actor, {
      courseSlug,
      slug: formData.get("slug"),
      title: formData.get("title"),
    });
    return finish(outcome, outcome.ok ? [`/admin/content/lessons/${courseSlug}/${String(formData.get("slug") ?? "")}`] : []);
  } catch (error) {
    return mapError(error, "content.lesson.create");
  }
}

export async function updateLessonAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:content:manage");
    const courseSlug = text(formData, "courseSlug");
    const lessonSlug = text(formData, "lessonSlug");
    const outcome = await updateLesson(actor, {
      courseSlug,
      lessonSlug,
      note: optionalText(formData, "note"),
      patch: {
        title: formData.get("title"),
        orderIndex: formData.get("orderIndex"),
        durationMinutes: formData.get("durationMinutes"),
        content: formData.get("content"),
        whyItMatters: formData.get("whyItMatters"),
        prerequisites: formData.get("prerequisites"),
        nextLessonHint: formData.get("nextLessonHint"),
        relatedLessonSlug: formData.get("relatedLessonSlug"),
        relatedCourseSlug: formData.get("relatedCourseSlug"),
        keyPoints: formData.get("keyPoints"),
        stuckHints: formData.get("stuckHints"),
        mistakesJson: formData.get("mistakesJson"),
        ...dotted(formData, "codeExample", CODE_EXAMPLE_FIELDS),
        ...dotted(formData, "secondCodeExample", CODE_EXAMPLE_FIELDS),
      },
    });
    return finish(outcome, [
      `/admin/content/lessons/${courseSlug}/${lessonSlug}`,
      `/courses/${courseSlug}`,
      `/learn/${courseSlug}/${lessonSlug}`,
    ]);
  } catch (error) {
    return mapError(error, "content.lesson.update");
  }
}

export async function setLessonStatusAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    // Boundary check only; the per-operation permission (author vs reviewer
    // tier) is enforced inside the service against the verified session.
    const actor = await requireAdminPermission("admin:content:view");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const courseSlug = text(formData, "courseSlug");
    const lessonSlug = text(formData, "lessonSlug");
    const operation = text(formData, "operation");
    const outcome = await setLessonStatus(actor, { courseSlug, lessonSlug, operation });
    return finish(outcome, [
      `/admin/content/lessons/${courseSlug}/${lessonSlug}`,
      `/courses/${courseSlug}`,
      `/learn/${courseSlug}/${lessonSlug}`,
    ]);
  } catch (error) {
    return mapError(error, "content.lesson.status");
  }
}

export async function createExerciseDraftAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:content:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const courseSlug = text(formData, "courseSlug");
    const outcome = await createExerciseDraft(actor, {
      courseSlug,
      slug: formData.get("slug"),
      title: formData.get("title"),
    });
    return finish(outcome, outcome.ok ? [`/admin/content/exercises/${String(formData.get("slug") ?? "")}`] : []);
  } catch (error) {
    return mapError(error, "content.exercise.create");
  }
}

export async function updateExerciseAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:content:manage");
    const slug = text(formData, "slug");
    const outcome = await updateExercise(actor, {
      slug,
      note: optionalText(formData, "note"),
      patch: {
        title: formData.get("title"),
        description: formData.get("description"),
        language: formData.get("language"),
        level: formData.get("level"),
        difficulty: formData.get("difficulty"),
        runnerAvailable: formData.get("runnerAvailable"),
        steps: formData.get("steps"),
        starterCode: formData.get("starterCode"),
        expectedHint: formData.get("expectedHint"),
        hint: formData.get("hint"),
      },
    });
    return finish(outcome, [`/admin/content/exercises/${slug}`, `/exercises`, `/lab`]);
  } catch (error) {
    return mapError(error, "content.exercise.update");
  }
}

export async function setExerciseStatusAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    // Boundary check only; the per-operation permission (author vs reviewer
    // tier) is enforced inside the service against the verified session.
    const actor = await requireAdminPermission("admin:content:view");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const slug = text(formData, "slug");
    const operation = text(formData, "operation");
    const outcome = await setExerciseStatus(actor, { slug, operation });
    return finish(outcome, [`/admin/content/exercises/${slug}`, `/exercises`, `/lab`]);
  } catch (error) {
    return mapError(error, "content.exercise.status");
  }
}

export async function restoreRevisionAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:content:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const outcome = await restoreContentRevision(actor, { revisionId: formData.get("revisionId") });
    const back = optionalText(formData, "back");
    return finish(outcome, back ? [back] : []);
  } catch (error) {
    return mapError(error, "content.revision.restore");
  }
}
