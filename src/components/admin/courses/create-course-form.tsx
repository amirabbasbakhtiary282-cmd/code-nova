"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "@/components/admin/action-state";
import { createCourseDraftAction } from "@/app/admin/(panel)/courses/actions";
import { COURSE_LANGUAGES, COURSE_LEVELS } from "@/lib/course-options";

const LANGUAGE_LABELS: Record<string, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
  typescript: "TypeScript",
  react: "React",
  nextjs: "Next.js",
  git: "Git",
  nodejs: "Node.js",
  python: "Python",
  sql: "SQL",
  algorithms: "الگوریتم",
};

const LEVEL_LABELS: Record<string, string> = {
  beginner: "مقدماتی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
};

/**
 * Creates a minimal, UNPUBLISHED draft course. It is invisible on the public
 * site until lessons exist and an admin publishes it. The server validates
 * every field; nothing here is trusted.
 */
export function CreateCourseForm() {
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => createCourseDraftAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" aria-label="ساخت دوره پیش‌نویس">
      {/* The server refuses to run without this explicit marker. */}
      <input type="hidden" name="confirm" value="yes" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="slug"
          type="text"
          label="شناسه دوره (slug)"
          placeholder="مثلاً python-advanced"
          dir="ltr"
          required
          pattern="[a-z0-9][a-z0-9-]{1,48}[a-z0-9]"
          maxLength={50}
          autoComplete="off"
          helper="حروف کوچک انگلیسی، عدد و خط تیره؛ یکتا و دائمی."
        />
        <Input
          name="title"
          type="text"
          label="عنوان دوره"
          placeholder="مثلاً پایتون پیشرفته"
          required
          minLength={3}
          maxLength={200}
          autoComplete="off"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="description" className="text-sm font-semibold text-foreground">
          توضیح کوتاه دوره
        </label>
        <textarea
          id="description"
          name="description"
          className="field min-h-24"
          placeholder="دوره چه چیزی یاد می‌دهد و برای چه کسی است؟ (۱۰ تا ۲۰۰۰ نویسه)"
          required
          minLength={10}
          maxLength={2000}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="language" className="text-sm font-semibold text-foreground">
            زبان اصلی
          </label>
          <select id="language" name="language" className="field" defaultValue="javascript" required>
            {COURSE_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {LANGUAGE_LABELS[language] ?? language}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="level" className="text-sm font-semibold text-foreground">
            سطح
          </label>
          <select id="level" name="level" className="field" defaultValue="beginner" required>
            {COURSE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {LEVEL_LABELS[level]}
              </option>
            ))}
          </select>
        </div>
        <Input
          name="durationMinutes"
          type="number"
          label="مدت تقریبی (دقیقه)"
          min={0}
          max={100000}
          step={1}
          defaultValue={0}
          dir="ltr"
          required
        />
      </div>
      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status">
          {state.message}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} className="min-w-40">
          ساخت دوره پیش‌نویس
        </Button>
      </div>
    </form>
  );
}
