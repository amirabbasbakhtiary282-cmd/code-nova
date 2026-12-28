"use server";

// Server Actions for the blog admin console.
//  - every action starts with requireAdminPermission on the exact permission
//    the section requires (review queue → admin:blog:review; moderation → admin:blog:moderate);
//  - the actor id always comes from the verified session, never from the form;
//  - audit rows (blog.post.publish|reject|hide, blog.report.resolve|dismiss)
//    are written by the repository in the same transaction as the write;
//  - a denial is audited with admin.access.denied before returning an error.
import { revalidatePath } from "next/cache";
import {
  ForbiddenError,
  requireAdminPermission,
  UnauthenticatedError,
  type AuthorizedAdmin,
} from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";
import {
  hidePost,
  publishPost,
  rejectPostToDraft,
  resolveReport,
  BlogServiceError,
} from "@/server/services/blog";
import type { AdminActionState } from "@/components/admin/action-state";

type BlogAdminPermission = "admin:blog:review" | "admin:blog:moderate";

async function guarded(
  permission: BlogAdminPermission,
  operation: string,
  fn: (actor: AuthorizedAdmin) => Promise<unknown>,
): Promise<AdminActionState> {
  let actor: AuthorizedAdmin;
  try {
    actor = await requireAdminPermission(permission);
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return { status: "error", message: "نشست شما معتبر نیست؛ دوباره وارد شوید." };
    }
    if (error instanceof ForbiddenError) {
      if (error.userId !== null) {
        await getRepositories()
          .audit.log(error.userId, "admin.access.denied", { operation })
          .catch(() => undefined);
      }
      return { status: "error", message: "شما اجازه‌ی این کار را ندارید." };
    }
    throw error;
  }
  try {
    await fn(actor);
  } catch (error) {
    if (error instanceof BlogServiceError) return { status: "error", message: error.message };
    throw error;
  }
  revalidatePath("/admin/blog");
  return { status: "success", message: "انجام شد." };
}

export async function publishPostAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const postId = String(formData.get("postId") ?? "");
  return guarded("admin:blog:review", "admin.blog.publish", (actor) => publishPost(actor, postId));
}

export async function rejectPostAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const postId = String(formData.get("postId") ?? "");
  const note = String(formData.get("note") ?? "");
  return guarded("admin:blog:review", "admin.blog.reject", (actor) => rejectPostToDraft(actor, postId, note));
}

export async function hidePostAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const postId = String(formData.get("postId") ?? "");
  return guarded("admin:blog:moderate", "admin.blog.hide", (actor) => hidePost(actor, postId));
}

export async function resolveReportAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const reportId = String(formData.get("reportId") ?? "");
  const resolution = String(formData.get("resolution") ?? "") === "dismiss" ? "dismiss" : "hide_target";
  return guarded("admin:blog:moderate", "admin.blog.report.resolve", (actor) => resolveReport(actor, reportId, resolution));
}
