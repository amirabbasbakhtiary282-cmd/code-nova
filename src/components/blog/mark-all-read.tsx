"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { markAllNotificationsReadAction } from "@/app/blog/actions";
import { Button } from "@/components/ui/button";

export function MarkAllReadButton({ unreadCount }: { unreadCount: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  if (unreadCount === 0) return null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await markAllNotificationsReadAction();
            setMessage(result.message);
            if (result.ok) router.refresh();
          })
        }
      >
        <CheckCheck className="h-4 w-4" aria-hidden /> همه را خوانده‌ام ({unreadCount.toLocaleString("fa-IR")})
      </Button>
      {message ? <span role="status" className="text-[11px] text-muted-foreground">{message}</span> : null}
    </span>
  );
}
