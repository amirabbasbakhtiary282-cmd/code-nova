"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSession } from "next-auth/react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changePasswordAction, type AuthFormState } from "../actions";

function ChangePasswordForm() {
  const { status } = useSession();
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(changePasswordAction, {});

  if (status === "unauthenticated") {
    return (
      <Alert variant="error">
        برای تغییر رمز عبور ابتدا <Link href="/login" className="text-primary hover:underline">وارد شو</Link>.
      </Alert>
    );
  }

  return (
    <>
      {state.error ? <Alert variant="error" className="mb-4">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success" className="mb-4">{state.success}</Alert> : null}
      <form action={formAction} className="space-y-4">
        <Input name="currentPassword" type="password" label="رمز عبور فعلی" placeholder="••••••••" required autoComplete="current-password" dir="ltr" />
        <Input name="newPassword" type="password" label="رمز عبور جدید" placeholder="••••••••" required autoComplete="new-password" dir="ltr" />
        <Input name="confirmPassword" type="password" label="تکرار رمز عبور جدید" placeholder="••••••••" required autoComplete="new-password" dir="ltr" />
        <Button type="submit" className="w-full" loading={pending}>تغییر رمز عبور</Button>
      </form>
      <p className="mt-4 text-xs leading-6 text-muted-foreground">
        رمز عبور جدید حداقل ۸ نویسه باشد و با رمز فعلی یکسان نباشد. نشست فعلی‌ات بعد از تغییر فعال می‌ماند.
      </p>
    </>
  );
}

export default function ChangePasswordPage() {
  return (
    <AuthShell title="تغییر رمز عبور" description="رمز عبور فعلی‌ات را وارد کن و یک رمز جدید انتخاب کن.">
      <ChangePasswordForm />
    </AuthShell>
  );
}
