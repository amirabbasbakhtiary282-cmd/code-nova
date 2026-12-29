"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flag, MessageCircle, Reply } from "lucide-react";
import { addCommentAction, reportContentAction, type BlogActionState, IDLE_BLOG_ACTION_STATE } from "@/app/blog/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { BlogCommentRecord } from "@/server/repositories";
import { ReportDialog } from "./report-dialog";

function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("fa-IR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
}

function CommentForm({
  postId,
  parentId,
  autoFocus = false,
  placeholder = "کامنت شما…",
  onDone,
}: {
  postId: string;
  parentId: string | null;
  autoFocus?: boolean;
  placeholder?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    async (previous: BlogActionState, formData: FormData) => {
      const next = await addCommentAction(previous, formData);
      if (next.status === "success") {
        router.refresh();
        onDone?.();
      }
      return next;
    },
    IDLE_BLOG_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="postId" value={postId} />
      {parentId ? <input type="hidden" name="parentId" value={parentId} /> : null}
      <Textarea
        name="body"
        required
        autoFocus={autoFocus}
        maxLength={2000}
        rows={parentId ? 2 : 3}
        placeholder={placeholder}
        aria-label={parentId ? "پاسخ به کامنت" : "کامنت جدید"}
        className="min-h-20"
      />
      {state.status === "error" ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">کامنت‌ها پس از ثبت برای همه نمایش داده می‌شوند؛ توهین/اسپم گزارش می‌شود.</p>
        <Button type="submit" size="sm" loading={pending}>ثبت</Button>
      </div>
    </form>
  );
}

export function CommentsSection({
  postId,
  postSlug,
  initialComments,
  isAuthenticated,
}: {
  postId: string;
  postSlug: string;
  initialComments: BlogCommentRecord[];
  isAuthenticated: boolean;
}) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string } | null>(null);

  const topLevel = initialComments.filter((comment) => !comment.parentId);
  const repliesByParent = new Map<string, BlogCommentRecord[]>();
  for (const comment of initialComments) {
    if (comment.parentId) {
      const list = repliesByParent.get(comment.parentId) ?? [];
      list.push(comment);
      repliesByParent.set(comment.parentId, list);
    }
  }

  const renderComment = (comment: BlogCommentRecord, isReply: boolean) => (
    <li
      key={comment.id}
      className={isReply ? "mr-6 border-r border-border pr-4 sm:mr-10" : undefined}
    >
      <article className="rounded-[1.75rem] border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <Link href={`/blog/author/${comment.author.username}`} className="font-semibold text-foreground/80 hover:text-primary">
            {comment.author.displayName}
          </Link>
          <time>{formatDate(comment.createdAt)}</time>
        </div>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground/90">{comment.body}</p>
        <div className="mt-2 flex items-center gap-3 text-[11px]">
          {isAuthenticated ? (
            <button type="button" onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)} className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary">
              <Reply className="h-3.5 w-3.5" aria-hidden /> پاسخ
            </button>
          ) : null}
          {isAuthenticated ? (
            <button type="button" onClick={() => setReportTarget({ id: comment.id })} className="inline-flex items-center gap-1 text-muted-foreground hover:text-error">
              <Flag className="h-3.5 w-3.5" aria-hidden /> گزارش
            </button>
          ) : null}
        </div>
        {replyTo === comment.id ? (
          <div className="mt-3 border-t border-border pt-3">
            <CommentForm postId={postId} parentId={comment.id} autoFocus placeholder="پاسخ شما…" onDone={() => setReplyTo(null)} />
          </div>
        ) : null}
      </article>
    </li>
  );

  return (
    <section aria-labelledby="comments-heading" className="flex flex-col gap-4">
      <h2 id="comments-heading" className="flex items-center gap-2 text-lg font-extrabold text-foreground">
        <MessageCircle className="h-5 w-5 text-primary" aria-hidden />
        کامنت‌ها ({initialComments.length.toLocaleString("fa-IR")})
      </h2>

      {isAuthenticated ? (
        <CommentForm postId={postId} parentId={null} />
      ) : (
        <p className="rounded-[1.75rem] border border-dashed border-border p-4 text-sm text-muted-foreground">
          <Link className="text-primary underline-offset-4 hover:underline" href={`/login?callbackUrl=/blog/${postSlug}`}>وارد شوید</Link> تا کامنت بگذارید.
        </p>
      )}

      {topLevel.length === 0 ? (
        <p className="text-sm text-muted-foreground">هنوز کامنتی ثبت نشده است؛ اولین نفر باشید.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {topLevel.map((comment) => (
            <li key={comment.id} className="flex flex-col gap-3">
              {renderComment(comment, false)}
              {(repliesByParent.get(comment.id) ?? []).map((reply) => renderComment(reply, true))}
            </li>
          ))}
        </ul>
      )}

      <ReportDialog
        open={reportTarget !== null}
        onClose={() => setReportTarget(null)}
        targetType="comment"
        targetId={reportTarget?.id ?? ""}
      />
    </section>
  );
}
