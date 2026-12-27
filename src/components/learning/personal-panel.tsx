"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck, Heart, HeartHandshake, NotebookPen, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { useLessonBookmarks, useLessonNote } from "@/features/progress/hooks";

interface PersonalPanelProps {
  courseSlug: string;
  lessonSlug: string;
}

/**
 * Private notes + bookmarks for a lesson. Guests store everything in their
 * per-browser localStorage; logged-in users additionally get scoped server
 * persistence (synced via the global progress-sync on login/mount).
 */
export function PersonalPanel({ courseSlug, lessonSlug }: PersonalPanelProps) {
  const { bookmarked, favorited, toggleBookmark, toggleFavorite } = useLessonBookmarks(courseSlug, lessonSlug);
  const { note, save, remove } = useLessonNote(courseSlug, lessonSlug);

  // `draft === null` means "show the stored note" — the field adopts the
  // server mirror automatically once the login merge delivers it.
  const [draft, setDraft] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const value = draft ?? note?.body ?? "";

  const handleSave = () => {
    startTransition(() => {
      save(value);
      setSavedAt(new Date().toLocaleTimeString("fa-IR"));
    });
  };

  const handleClear = () => {
    setDraft("");
    remove();
    setSavedAt("");
  };

  return (
    <Card className="mt-8 border-white/10 bg-surface/75">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 text-secondary-accent" aria-hidden />
          یادداشت و نشانه
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={bookmarked ? "primary" : "outline"}
            onClick={toggleBookmark}
            aria-pressed={bookmarked}
            className="gap-1"
          >
            {bookmarked ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
            {bookmarked ? "نشان‌شده" : "نشان کن"}
          </Button>
          <Button
            size="sm"
            variant={favorited ? "primary" : "outline"}
            onClick={toggleFavorite}
            aria-pressed={favorited}
            className="gap-1"
          >
            {favorited ? <HeartHandshake className="h-4 w-4" aria-hidden /> : <Heart className="h-4 w-4" aria-hidden />}
            {favorited ? "محبوبیت ثبت شد" : "به محبوب‌ها"}
          </Button>
        </div>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        این یادداشت خصوصی است و فقط برای خودت نمایش داده می‌شود. {note ? null : <Badge variant="neutral">هنوز ذخیره نشده</Badge>}
      </p>

      <textarea
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={"هر چیزی که می‌خواهی درباره این درس به خاطر بسپاری…"}
        maxLength={5000}
        rows={3}
        className="mt-3 w-full rounded-lg border border-white/10 bg-surface-elevated p-3 text-sm leading-relaxed text-foreground outline-none transition-colors focus:border-primary/50"
        aria-label="یادداشت شخصی درس"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={handleSave} disabled={isPending || value.trim().length === 0}>
          {isPending ? "در حال ذخیره…" : "ذخیره یادداشت"}
        </Button>
        {note ? (
          <Button size="sm" variant="ghost" onClick={handleClear} className="gap-1">
            <Trash2 className="h-4 w-4" aria-hidden />
            پاک‌کردن
          </Button>
        ) : null}
        {savedAt ? <span className="text-xs text-muted-foreground">آخرین ذخیره: {savedAt}</span> : null}
        {note?.updatedAt ? (
          <span className="text-[11px] text-muted-foreground">
            ذخیره‌شده: {new Date(note.updatedAt).toLocaleDateString("fa-IR")}
          </span>
        ) : null}
      </div>
    </Card>
  );
}
