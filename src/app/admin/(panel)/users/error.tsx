"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Unexpected render errors in the users module. Details stay on the server log. */
export default function AdminUsersError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="flex flex-col gap-4 p-6 sm:p-8">
      <h2 className="text-lg font-bold text-foreground">بارگذاری این بخش ممکن نشد</h2>
      <Alert variant="error">خطایی رخ داد. هیچ داده‌ای تغییر نکرده است؛ دوباره تلاش کنید.</Alert>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={reset}>
          تلاش دوباره
        </Button>
      </div>
    </Card>
  );
}
