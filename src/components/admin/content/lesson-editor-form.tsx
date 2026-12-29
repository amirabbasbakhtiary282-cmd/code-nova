"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "@/components/admin/action-state";
import { updateLessonAction } from "@/app/admin/(panel)/content/actions";
import type { AdminLessonDetail } from "@/server/repositories/types";

function linesOf(items: string[]): string {
  return items.join("\n");
}

function CodeExampleFields({ prefix, example, label }: {
  prefix: string;
  example: AdminLessonDetail["codeExample"];
  label: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-[1.75rem] border border-border p-4">
      <legend className="px-2 text-xs font-bold text-muted-foreground">{label}</legend>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input name={`${prefix}.language`} type="text" label="زبان کد" defaultValue={example.language} dir="ltr" maxLength={40} autoComplete="off" />
        <Input name={`${prefix}.caption`} type="text" label="عنوان مثال" defaultValue={example.caption} maxLength={300} autoComplete="off" className="sm:col-span-2" />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${prefix}.code`} className="text-sm font-semibold text-foreground">
          کد مثال
        </label>
        <textarea id={`${prefix}.code`} name={`${prefix}.code`} className="field min-h-32 font-mono text-xs leading-6" dir="ltr" defaultValue={example.code} maxLength={50000} spellCheck={false} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name={`${prefix}.expectedOutput`} type="text" label="خروجی مورد انتظار (اختیاری)" defaultValue={example.expectedOutput ?? ""} dir="ltr" maxLength={2000} autoComplete="off" />
        <Input name={`${prefix}.outputPreview`} type="text" label="پیش‌نمایش خروجی (اختیاری)" defaultValue={example.outputPreview ?? ""} dir="ltr" maxLength={2000} autoComplete="off" />
      </div>
      <Input name={`${prefix}.explanation`} type="text" label="توضیح مثال (اختیاری)" defaultValue={example.explanation ?? ""} maxLength={5000} autoComplete="off" />
      <div className="flex flex-col gap-2">
        <label htmlFor={`${prefix}.previewHtml`} className="text-sm font-semibold text-foreground">
          HTML پیش‌نمایش (اختیاری)
        </label>
        <textarea id={`${prefix}.previewHtml`} name={`${prefix}.previewHtml`} className="field min-h-16 font-mono text-xs leading-6" dir="ltr" defaultValue={example.previewHtml ?? ""} maxLength={50000} spellCheck={false} />
      </div>
    </fieldset>
  );
}

/**
 * Full lesson editor. Every field is re-validated on the server; the form
 * only collects input. Saving snapshots the pre-change row into
 * content_revisions inside the same transaction.
 */
export function LessonEditorForm({ lesson }: { lesson: AdminLessonDetail }) {
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => updateLessonAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label="ویرایش درس">
      <input type="hidden" name="courseSlug" value={lesson.courseSlug} />
      <input type="hidden" name="lessonSlug" value={lesson.slug} />

      <div className="grid gap-4 sm:grid-cols-[1fr_8rem_10rem]">
        <Input name="title" type="text" label="عنوان درس" defaultValue={lesson.title} required minLength={3} maxLength={200} autoComplete="off" />
        <Input name="orderIndex" type="number" label="ترتیب" dir="ltr" defaultValue={lesson.orderIndex} min={1} max={10000} step={1} required />
        <Input name="durationMinutes" type="number" label="مدت (دقیقه)" dir="ltr" defaultValue={lesson.durationMinutes} min={1} max={100000} step={1} required />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="content" className="text-sm font-semibold text-foreground">
          متن درس (مارک‌داون)
        </label>
        <textarea id="content" name="content" className="field min-h-48 font-mono text-sm leading-7" defaultValue={lesson.content} required minLength={10} maxLength={100000} spellCheck={false} />
      </div>

      <div className="grid gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="whyItMatters" className="text-sm font-semibold text-foreground">
            چرا مهم است؟
          </label>
          <textarea id="whyItMatters" name="whyItMatters" className="field min-h-16" defaultValue={lesson.whyItMatters} maxLength={5000} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="prerequisites" className="text-sm font-semibold text-foreground">
            پیش‌نیازها
          </label>
          <textarea id="prerequisites" name="prerequisites" className="field min-h-16" defaultValue={lesson.prerequisites} maxLength={2000} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="keyPoints" className="text-sm font-semibold text-foreground">
            نکات کلیدی (هر خط یک نکته)
          </label>
          <textarea id="keyPoints" name="keyPoints" className="field min-h-32 font-mono text-xs leading-6" defaultValue={linesOf(lesson.keyPoints)} maxLength={4000} spellCheck={false} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="stuckHints" className="text-sm font-semibold text-foreground">
            راهنمای گیر افتادن (هر خط یک مورد)
          </label>
          <textarea id="stuckHints" name="stuckHints" className="field min-h-32 font-mono text-xs leading-6" defaultValue={linesOf(lesson.stuckHints)} maxLength={4000} spellCheck={false} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="mistakesJson" className="text-sm font-semibold text-foreground">
          اشتباه‌های رایج (JSON: <code dir="ltr">[{"{ \"mistake\": \"…\", \"why\": \"…\", \"fix\": \"…\" }"}]</code>)
        </label>
        <textarea id="mistakesJson" name="mistakesJson" className="field min-h-28 font-mono text-xs leading-6" dir="ltr" defaultValue={JSON.stringify(lesson.mistakes, null, 2)} maxLength={20000} spellCheck={false} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input name="nextLessonHint" type="text" label="اشاره به درس بعدی" defaultValue={lesson.nextLessonHint} maxLength={500} autoComplete="off" className="sm:col-span-3" />
        <Input name="relatedLessonSlug" type="text" label="شناسه درس مرتبط" defaultValue={lesson.relatedLessonSlug} dir="ltr" maxLength={120} autoComplete="off" />
        <Input name="relatedCourseSlug" type="text" label="شناسه دوره مرتبط (خالی = همان دوره)" defaultValue={lesson.relatedCourseSlug ?? ""} dir="ltr" maxLength={120} autoComplete="off" />
      </div>

      <CodeExampleFields prefix="codeExample" example={lesson.codeExample} label="مثال کد اصلی" />
      <CodeExampleFields prefix="secondCodeExample" example={lesson.secondCodeExample} label="مثال کد دوم" />

      <Input name="note" type="text" label="یادداشت بازبینی (اختیاری)" placeholder="مثلاً اصلاح توضیح مثال دوم" maxLength={300} autoComplete="off" />

      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status">
          {state.message}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} className="min-w-44">
          ذخیره تغییرات درس
        </Button>
      </div>
    </form>
  );
}
