"use client";

import { useActionState } from "react";
import { saveOwnProfileAction, type BlogActionState, IDLE_BLOG_ACTION_STATE } from "@/app/blog/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ProfileForm({
  initialValues,
  usernameLocked = false,
}: {
  initialValues: { username: string; displayName: string; bio: string };
  usernameLocked?: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveOwnProfileAction, IDLE_BLOG_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Input
        name="username"
        label="نام کاربری"
        required
        minLength={3}
        maxLength={32}
        defaultValue={initialValues.username}
        placeholder="مثلاً sara_code"
        helper="۳ تا ۳۲ نویسه: حروف انگلیسی کوچک، عدد و _ · آدرس پروفایل شما می‌شود"
        pattern="[a-z0-9_]{3,32}"
        dir="ltr"
        autoComplete="off"
        spellCheck={false}
      />
      <Input
        name="displayName"
        label="نام نمایشی"
        required
        minLength={2}
        maxLength={80}
        defaultValue={initialValues.displayName}
        placeholder="مثلاً سارا محمدی"
      />
      <Textarea
        name="bio"
        label="بیو (اختیاری)"
        maxLength={280}
        rows={3}
        defaultValue={initialValues.bio}
        placeholder="یک خط درباره‌ی خودتان…"
        helper="حداکثر ۲۸۰ نویسه"
      />
      {state.status === "error" ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
      {state.status === "success" ? <Alert variant="success" role="status">{state.message}</Alert> : null}
      <div>
        <Button type="submit" loading={pending}>ذخیره‌ی پروفایل</Button>
      </div>
    </form>
  );
}
