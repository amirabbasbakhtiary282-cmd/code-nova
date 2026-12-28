"use server";

// Server Actions for admin course management.
//
// Security properties (each mirrors admin user management):
//  - every action starts with requireAdminPermission("admin:courses:manage"):
//    an unauthenticated caller, a learner, or a forged request is rejected
//    before any input is read;
//  - the actor id comes from the verified session, never from the form;
//  - inputs are read by name from FormData and validated against allowlists
//    (slug pattern, language/level, integer duration). Unknown fields are ignored;
//  - the write and its audit_logs row commit atomically in the repository
//    (transaction + shared advisory lock);
//  - the public catalog is revalidated by tag on every successful mutation,
//    so publication/ordering take effect immediately;
//  - errors are mapped to safe Persian messages; internal details stay server-side.
import { revalidatePath, updateTag } from "next/cache";
import {
  ForbiddenError,
  requireAdminPermission,
  UnauthenticatedError,
} from "@/server/authz/session";
import {
  AdminCourseInputError,
  AdminCoursePermissionError,
  createCourseDraft,
  moveCourse,
  setCoursePublished,
  type AdminCourseChangeOutcome,
} from "@/server/services/admin-courses";
import { CATALOG_TAG } from "@/server/services/course-catalog";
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
  if (error instanceof AdminCoursePermissionError) {
    return failure("دسترسی مدیریت ندارید.");
  }
  if (error instanceof AdminCourseInputError || error instanceof RepositoryUnsupportedError) {
    return failure(error.message);
  }
  // Unexpected failure: the transaction was rolled back, so nothing changed.
  console.error("[admin-courses] action failed", error instanceof Error ? error.name : "unknown");
  return failure("خطای داخلی رخ داد و تغییری ثبت نشد. دوباره تلاش کنید.");
}

function finish(outcome: AdminCourseChangeOutcome, revalidate: string[] = []): AdminActionState {
  if (!outcome.ok) return failure(outcome.message);
  // Server Action: expire the catalog projection immediately (read-your-own-writes).
  updateTag(CATALOG_TAG);
  revalidatePath("/courses");
  revalidatePath("/");
  revalidatePath("/exercises");
  revalidatePath("/lab");
  revalidatePath("/admin/courses");
  for (const path of revalidate) revalidatePath(path);
  return { status: "success", message: outcome.message };
}

function isConfirmed(formData: FormData): boolean {
  return formData.get("confirm") === "yes";
}

export async function setCoursePublishedAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:courses:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const operation = formData.get("operation");
    if (operation !== "publish" && operation !== "unpublish") {
      return failure("عملیات نامعتبر است.");
    }
    const slug = formData.get("slug");
    const outcome = await setCoursePublished(actor, { slug, published: operation === "publish" });
    const slugValue = typeof slug === "string" ? slug : undefined;
    return finish(outcome, slugValue ? [`/courses/${slugValue}`, `/admin/courses/${slugValue}`] : []);
  } catch (error) {
    return mapError(error, "course.publish");
  }
}

export async function moveCourseAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:courses:manage");
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const direction = formData.get("direction");
    if (direction !== "up" && direction !== "down") {
      return failure("جهت جابجایی نامعتبر است.");
    }
    const outcome = await moveCourse(actor, { slug: formData.get("slug"), direction });
    return finish(outcome, [`/admin/courses/${typeof formData.get("slug") === "string" ? formData.get("slug") : ""}`]);
  } catch (error) {
    return mapError(error, "course.move");
  }
}

export async function createCourseDraftAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireAdminPermission("admin:courses:manage");
    // The create form is a normal submit (no destructive effect); it still
    // requires the explicit confirm marker so it cannot be triggered cross-site.
    if (!isConfirmed(formData)) return failure(CONFIRM_REQUIRED);

    const outcome = await createCourseDraft(actor, {
      slug: formData.get("slug"),
      title: formData.get("title"),
      description: formData.get("description"),
      language: formData.get("language"),
      level: formData.get("level"),
      durationMinutes: formData.get("durationMinutes"),
    });
    return finish(outcome, outcome.ok ? [`/admin/courses/${outcome.course.slug}`] : []);
  } catch (error) {
    return mapError(error, "course.create");
  }
}
