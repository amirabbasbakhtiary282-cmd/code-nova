"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createPostAction, updatePostAction, type BlogActionState, IDLE_BLOG_ACTION_STATE } from "@/app/blog/actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface PostFormInitialValues {
  title: string;
  excerpt: string;
  bodyMarkdown: string;
}

function IntentButton({ intent, label, variant }: { intent: "draft" | "submit"; label: string; variant: "secondary" | "primary" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" name="intent" value={intent} variant={variant} loading={pending} disabled={pending}>
      {label}
    </Button>
  );
}

/**
 * Composer for creating (`/blog/new`) and editing (`/blog/edit/[id]`) a post.
 * Two intents: save as draft, or submit for review. Authorization and the
 * status rules live in the Server Action — this form only collects input.
 */
export function PostForm({
  mode,
  postId,
  initialValues,
  statusLabel,
}: {
  mode: "create" | "edit";
  postId?: string;
  initialValues: PostFormInitialValues;
  statusLabel?: string;
}) {
  const action =
    mode === "create" ? createPostAction : updatePostAction.bind(null, postId ?? "");
  const [state, formAction] = useActionState(
    async (previous: BlogActionState, formData: FormData) => action(previous, formData),
    IDLE_BLOG_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {statusLabel ? <div><Badge variant="warning">{statusLabel}</Badge></div> : null}

      <Input
        name="title"
        label="عنوان مقاله"
        required
        minLength={5}
        maxLength={180}
        defaultValue={initialValues.title}
        placeholder="مثلاً: چرا یادگیری TypeScript ارزشش را دارد؟"
        helper="۵ تا ۱۸۰ نویسه"
      />
      <Input
        name="excerpt"
        label="خلاصه (اختیاری)"
        maxLength={280}
        defaultValue={initialValues.excerpt}
        placeholder="یک یا دو جمله درباره‌ی مقاله…"
        helper="در فید و سئو نمایش داده می‌شود (حداکثر ۲۸۰ نویسه)"
      />
      <Textarea
        name="bodyMarkdown"
        label="متن مقاله (Markdown)"
        required
        minLength={20}
        maxLength={20000}
        defaultValue={initialValues.bodyMarkdown}
        rows={18}
        className="font-mono text-left"
        placeholder={"متن مقاله را با Markdown بنویسید…\n\n## عنوان بخش\nمتن…\n\n```ts\nconst hello = \"world\";\n```"}
        helper="۲۰ تا ۲۰٬۰۰۰ نویسه · کد در بلوک‌های سه‌نقطه‌ای"
      />

      {state.status === "error" ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert variant="success" role="status">{state.message}</Alert> : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <IntentButton intent="draft" label="ذخیره‌ی پیش‌نویس" variant="secondary" />
        <IntentButton intent="submit" label="ارسال برای بازبینی و انتشار" variant="primary" />
      </div>
      <p className="text-xs leading-6 text-muted-foreground">
        انتشار مستقیم وجود ندارد: هر مقاله پس از بازبینی یک عضو تیم منتشر می‌شود. پیش‌نویس‌ها را فقط خودتان و تیم نظارت می‌بینید.
      </p>
    </form>
  );
}
