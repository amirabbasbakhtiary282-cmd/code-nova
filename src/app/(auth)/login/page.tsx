"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginAction, type AuthFormState } from "../actions";

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard";
  const registered = searchParams.get("registered") === "1";
  const passwordChanged = searchParams.get("passwordChanged") === "1";
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(loginAction, {});

  return (
    <>
      {registered ? <Alert variant="success" className="mb-4">ثبت‌نام موفق بود — حالا وارد شو.</Alert> : null}
      {passwordChanged ? <Alert variant="success" className="mb-4">رمز عبور تغییر کرد — با رمز جدید وارد شو.</Alert> : null}
      {state.error ? <Alert variant="error" className="mb-4">{state.error}</Alert> : null}
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Input name="identifier" type="text" label="نام کاربری یا ایمیل" placeholder="you@example.com" required autoComplete="username" dir="ltr" />
        <Input name="password" type="password" label="رمز عبور" placeholder="••••••••" required autoComplete="current-password" dir="ltr" />
        <Button type="submit" className="w-full" loading={pending}>ورود</Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">حساب نداری؟ <Link href="/register" className="text-primary hover:underline">ثبت‌نام کن</Link></p>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">کاربر مهمان؟ پیشرفت درس‌ها به‌صورت محلی در مرورگرت ذخیره می‌شود — <Link href="/courses" className="text-primary hover:underline">برو سراغ دوره‌ها</Link></p>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthShell title="ورود" description="با حساب کاربری‌ات وارد شو تا پیشرفت یادگیری‌ات در دیتابیس ذخیره شود.">
      <Suspense fallback={<div className="text-sm text-muted-foreground">در حال بارگذاری...</div>}><LoginForm /></Suspense>
    </AuthShell>
  );
}
