"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "@/components/admin/action-state";
import { updateExerciseAction } from "@/app/admin/(panel)/content/actions";
import { COURSE_LANGUAGES, COURSE_LEVELS } from "@/lib/course-options";
import type { AdminExerciseDetail } from "@/server/repositories/types";

/** Full exercise editor. Server re-validates everything; saving snapshots the pre-change row. */
export function ExerciseEditorForm({ exercise }: { exercise: AdminExerciseDetail }) {
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => updateExerciseAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label="ویرایش تمرین">
      <input type="hidden" name="slug" value={exercise.slug} />

      <Input name="title" type="text" label="عنوان تمرین" defaultValue={exercise.title} required minLength={3} maxLength={200} autoComplete="off" />

      <div className="flex flex-col gap-2">
        <label htmlFor="description" className="text-sm font-semibold text-foreground">
          توضیح مسئله
        </label>
        <textarea id="description" name="description" className="field min-h-32" defaultValue={exercise.description} required minLength={10} maxLength={5000} />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="language" className="text-sm font-semibold text-foreground">
            زبان
          </label>
          <select id="language" name="language" className="field" defaultValue={exercise.language} required>
            {COURSE_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="level" className="text-sm font-semibold text-foreground">
            سطح
          </label>
          <select id="level" name="level" className="field" defaultValue={exercise.level} required>
            {COURSE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level === "beginner" ? "مقدماتی" : level === "intermediate" ? "متوسط" : "پیشرفته"}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="difficulty" className="text-sm font-semibold text-foreground">
            دشواری
          </label>
          <select id="difficulty" name="difficulty" className="field" defaultValue={exercise.difficulty} required>
            <option value="easy">آسان</option>
            <option value="challenge">چالش</option>
          </select>
        </div>
        <label className="flex min-h-11 items-center gap-2 self-end rounded-[1.35rem] border border-border px-3 text-sm font-semibold text-foreground">
          <input type="checkbox" name="runnerAvailable" defaultChecked={exercise.runnerAvailable} className="h-4 w-4" />
          اجرای مرورگری
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="steps" className="text-sm font-semibold text-foreground">
          گام‌های حل (هر خط یک گام)
        </label>
        <textarea id="steps" name="steps" className="field min-h-28 font-mono text-xs leading-6" defaultValue={exercise.steps.join("\n")} maxLength={6000} spellCheck={false} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="starterCode" className="text-sm font-semibold text-foreground">
          کد شروع
        </label>
        <textarea id="starterCode" name="starterCode" className="field min-h-44 font-mono text-xs leading-6" dir="ltr" defaultValue={exercise.starterCode} maxLength={50000} spellCheck={false} />
      </div>

      <Input name="expectedHint" type="text" label="راهنمای نتیجه مورد انتظار" defaultValue={exercise.expectedHint} maxLength={2000} autoComplete="off" />
      <Input name="hint" type="text" label="راهنمای اضافه (اختیاری)" defaultValue={exercise.hint ?? ""} maxLength={2000} autoComplete="off" />

      <Input name="note" type="text" label="یادداشت بازبینی (اختیاری)" placeholder="مثلاً اصلاح کد شروع" maxLength={300} autoComplete="off" />

      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status">
          {state.message}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} className="min-w-44">
          ذخیره تغییرات تمرین
        </Button>
      </div>
    </form>
  );
}
