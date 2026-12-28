"use client";

import { useState, useTransition } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { toggleFollowAction } from "@/app/blog/actions";
import { Button } from "@/components/ui/button";

export function FollowButton({
  authorUserId,
  initialFollowing,
  disabled = false,
}: {
  authorUserId: number;
  initialFollowing: boolean;
  disabled?: boolean;
}) {
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const onClick = () => {
    startTransition(async () => {
      const result = await toggleFollowAction(authorUserId);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setFollowing(Boolean(result.active));
      setMessage(null);
    });
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={following ? "outline" : "primary"}
        size="md"
        onClick={onClick}
        disabled={disabled || pending}
        aria-pressed={following}
      >
        {following ? <UserCheck className="h-4 w-4" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
        {following ? "دنبال می‌کنید" : "دنبال کردن"}
      </Button>
      {message ? <span role="alert" className="text-[11px] text-error">{message}</span> : null}
    </span>
  );
}
