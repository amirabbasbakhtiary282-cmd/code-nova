"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerAction, type AuthFormState } from "../actions";

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(registerAction, {});

  return (
    <AuthShell title="ثبت‌نام" description="حساب بساز تا پیشرفتت در درس‌ها و تمرین‌ها دائمی ذخیره شود و بین دستگاه‌ها همراهت بماند.">
      {state.error ? <Alert variant="error" className="mb-4">{state.error}</Alert> : null}
      <form action={formAction} className="space-y-4">
        <Input name="name" type="text" label="نام" placeholder="مثلاً سارا" required autoComplete="name" minLength={2} />
        <Input name="email" type="email" label="ایمیل" placeholder="you@example.com" required autoComplete="email" dir="ltr" />
        <Input
          name="password"
          type="password"
          label="رمز عبور"
          placeholder="حداقل ۸ نویسه"
          required
          autoComplete="new-password"
          minLength={8}
          dir="ltr"
          helper="رمز عبور با bcrypt هش می‌شود و به‌صورت خام ذخیره نمی‌گردد."
        />
        <Button type="submit" className="w-full" loading={pending}>ساخت حساب و ورود</Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">قبلاً ثبت‌نام کرده‌ای؟ <Link href="/login" className="text-primary hover:underline">وارد شو</Link></p>
    </AuthShell>
  );
}
