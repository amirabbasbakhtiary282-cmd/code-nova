"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportDialog } from "./report-dialog";

export function ReportPostButton({ postId, postTitle, isAuthor }: { postId: string; postTitle: string; isAuthor: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`گزارش مقاله: ${postTitle}`}>
        <Flag className="h-4 w-4" aria-hidden /> گزارش
      </Button>
      <ReportDialog open={open} onClose={() => setOpen(false)} targetType="post" targetId={postId} defaultAppeal={isAuthor} />
    </>
  );
}
