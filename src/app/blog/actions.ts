"use server";

// Server Actions for Nova Blog (public surface).
//  - every action re-derives the caller from the verified session + DB
//    (account lifecycle enforced); nothing about the actor comes from the form;
//  - personal mutations are rate-limited per user in the service layer;
//  - staff-only transitions live in /admin/blog/actions.ts, not here;
//  - post content is rendered with ReactMarkdown (no raw HTML), so stored
//    markdown cannot inject scripts.
import { revalidatePath } from "next/cache";
import {

  addComment,
  BlogServiceError,
  createPostDraft,
  markAllNotificationsRead,
  reportContent,
  saveOwnProfile,
  submitPostForReview,
  toggleAuthorFollow,
  togglePostLike,
  updatePost,
} from "@/server/services/blog";

export interface BlogActionState {
  status: "idle" | "success" | "error";
  message: string;
}
export const IDLE_BLOG_ACTION_STATE: BlogActionState = { status: "idle", message: "" };

function toState(error: unknown): BlogActionState {
  if (error instanceof BlogServiceError) {
    return { status: "error", message: error.message };
  }
  console.error("[blog] action failed", error instanceof Error ? error.name : "unknown");
  return { status: "error", message: "خطایی رخ داد؛ دوباره تلاش کنید." };
}

export async function saveOwnProfileAction(_prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    await saveOwnProfile({
      username: String(formData.get("username") ?? ""),
      displayName: String(formData.get("displayName") ?? ""),
      bio: String(formData.get("bio") ?? ""),
    });
    revalidatePath("/blog/me");
    return { status: "success", message: "پروفایل نویسنده ذخیره شد." };
  } catch (error) {
    return toState(error);
  }
}

export async function createPostAction(_prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    const intent = String(formData.get("intent") ?? "draft");
    const post = await createPostDraft({
      title: String(formData.get("title") ?? ""),
      excerpt: String(formData.get("excerpt") ?? ""),
      bodyMarkdown: String(formData.get("bodyMarkdown") ?? ""),
    });
    if (intent === "submit") {
      await submitPostForReview(post.id);
      revalidatePath("/blog/me");
      return { status: "success", message: "مقاله برای بازبینی ارسال شد. پس از تأیید منتشر می‌شود." };
    }
    revalidatePath("/blog/me");
    return { status: "success", message: "پیش‌نویس ذخیره شد. از /blog/me ادامه دهید." };
  } catch (error) {
    return toState(error);
  }
}

export async function updatePostAction(postId: string, _prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    const intent = String(formData.get("intent") ?? "save");
    const post = await updatePost(postId, {
      title: String(formData.get("title") ?? ""),
      excerpt: String(formData.get("excerpt") ?? ""),
      bodyMarkdown: String(formData.get("bodyMarkdown") ?? ""),
    });
    if (intent === "submit") {
      await submitPostForReview(post.id);
      revalidatePath("/blog/me");
      return { status: "success", message: "تغییرات ذخیره و برای بازبینی ارسال شد." };
    }
    revalidatePath("/blog/me");
    return { status: "success", message: "تغییرات ذخیره شد." };
  } catch (error) {
    return toState(error);
  }
}

export async function submitPostAction(_prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    const postId = String(formData.get("postId") ?? "");
    await submitPostForReview(postId);
    revalidatePath("/blog/me");
    return { status: "success", message: "مقاله برای بازبینی ارسال شد." };
  } catch (error) {
    return toState(error);
  }
}

export interface ToggleState {
  ok: boolean;
  message: string;
  active?: boolean;
  count?: number;
}

export async function toggleLikeAction(postId: string, slug?: string): Promise<ToggleState> {
  try {
    const result = await togglePostLike(postId);
    if (slug) revalidatePath(`/blog/${slug}`);
    return { ok: true, message: result.liked ? "پسندیدید." : "پسند شما برداشته شد.", active: result.liked, count: result.likeCount };
  } catch (error) {
    if (error instanceof BlogServiceError) return { ok: false, message: error.message };
    console.error("[blog] like failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, message: "خطایی رخ داد." };
  }
}

export async function toggleFollowAction(authorUserId: number): Promise<ToggleState> {
  try {
    const result = await toggleAuthorFollow(authorUserId);
    return { ok: true, message: result.following ? "این نویسنده را دنبال می‌کنید." : "دنبال کردن متوقف شد.", active: result.following };
  } catch (error) {
    if (error instanceof BlogServiceError) return { ok: false, message: error.message };
    console.error("[blog] follow failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, message: "خطایی رخ داد." };
  }
}

export async function addCommentAction(_prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    await addComment({
      postId: String(formData.get("postId") ?? ""),
      parentId: String(formData.get("parentId") ?? "") || null,
      body: String(formData.get("body") ?? ""),
    });
    return { status: "success", message: "کامنت شما ثبت شد." };
  } catch (error) {
    return toState(error);
  }
}

export async function reportContentAction(_prev: BlogActionState, formData: FormData): Promise<BlogActionState> {
  try {
    await reportContent({
      targetType: String(formData.get("targetType") ?? ""),
      targetId: String(formData.get("targetId") ?? ""),
      reason: String(formData.get("reason") ?? ""),
      details: String(formData.get("details") ?? ""),
      isAppeal: String(formData.get("isAppeal") ?? "") === "true",
    });
    return { status: "success", message: "گزارش شما ثبت شد؛ تیم نظارت بررسی می‌کند." };
  } catch (error) {
    return toState(error);
  }
}

export async function markAllNotificationsReadAction(): Promise<{ ok: boolean; message: string }> {
  try {
    const count = await markAllNotificationsRead();
    revalidatePath("/notifications");
    return { ok: true, message: count > 0 ? `${count} اعلان خوانده شد.` : "اعلان خوانده‌نشده‌ای نبود." };
  } catch (error) {
    if (error instanceof BlogServiceError) return { ok: false, message: error.message };
    return { ok: false, message: "خطایی رخ داد." };
  }
}
