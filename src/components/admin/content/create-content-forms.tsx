"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IDLE_ADMIN_ACTION_STATE, type AdminActionState } from "@/components/admin/action-state";
import {
  createExerciseDraftAction,
  createLessonDraftAction,
} from "@/app/admin/(panel)/content/actions";
import type { CourseOption } from "./lesson-filters";

function toSlugHint(courseSlug: string): string {
  return `${courseSlug}-mozoo-ye-dars`;
}

/** Creates a minimal, UNPUBLISHED draft lesson inside a course. Server validates everything. */
export function CreateLessonForm({ courses }: { courses: CourseOption[] }) {
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => createLessonDraftAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );

  return (
    <form id="create-lesson-form" action={formAction} className="flex flex-col gap-4" aria-label="ساخت پیش‌نویس درس">
      <input type="hidden" name="confirm" value="yes" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="lesson-course" className="text-sm font-semibold text-foreground">
            دوره
          </label>
          <select id="lesson-course" name="courseSlug" className="field" required defaultValue={courses[0]?.slug ?? ""}>
            {courses.map((course) => (
              <option key={course.slug} value={course.slug}>
                {course.title}
              </option>
            ))}
          </select>
        </div>
        <Input
          name="slug"
          type="text"
          label="شناسه درس (slug)"
          placeholder="مثلاً python-advanced-decorators"
          dir="ltr"
          required
          pattern="[a-z0-9][a-z0-9-]{0,118}[a-z0-9]"
          maxLength={120}
          autoComplete="off"
          helper="حروف کوچک انگلیسی، عدد و خط تیره؛ یکتا و دائمی."
        />
      </div>
      <Input
        name="title"
        type="text"
        label="عنوان درس"
        placeholder="مثلاً دکوراتورها در پایتون"
        required
        minLength={3}
        maxLength={200}
        autoComplete="off"
      />
      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status">
          {state.message}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} className="min-w-44">
          ساخت پیش‌نویس درس
        </Button>
      </div>
    </form>
  );
}

/** Creates a minimal, UNPUBLISHED standalone exercise draft. Server validates everything. */
export function CreateExerciseForm({ courses }: { courses: CourseOption[] }) {
  const [state, formAction, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => createExerciseDraftAction(previous, formData),
    IDLE_ADMIN_ACTION_STATE,
  );
  const firstCourse = courses[0]?.slug ?? "html-basics";

  return (
    <form id="create-exercise-form" action={formAction} className="flex flex-col gap-4" aria-label="ساخت پیش‌نویس تمرین">
      <input type="hidden" name="confirm" value="yes" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="exercise-course" className="text-sm font-semibold text-foreground">
            دوره مالک
          </label>
          <select id="exercise-course" name="courseSlug" className="field" required defaultValue={firstCourse}>
            {courses.map((course) => (
              <option key={course.slug} value={course.slug}>
                {course.title}
              </option>
            ))}
          </select>
        </div>
        <Input
          name="slug"
          type="text"
          label="شناسه تمرین (slug)"
          placeholder={toSlugHint(firstCourse)}
          dir="ltr"
          required
          pattern="[a-z0-9][a-z0-9-]{0,118}[a-z0-9]"
          maxLength={120}
          autoComplete="off"
          helper="حروف کوچک انگلیسی، عدد و خط تیره؛ یکتا و دائمی."
        />
      </div>
      <Input
        name="title"
        type="text"
        label="عنوان تمرین"
        placeholder="مثلاً چالش ترکیبی Flexbox"
        required
        minLength={3}
        maxLength={200}
        autoComplete="off"
      />
      {state.status !== "idle" ? (
        <Alert variant={state.status === "success" ? "success" : "error"} role="status">
          {state.message}
        </Alert>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} className="min-w-44">
          ساخت پیش‌نویس تمرین
        </Button>
      </div>
    </form>
  );
}
