import type { Lesson } from "@/types";

/** Content-authored lesson fields; stable IDs, course slugs, and order are derived once. */
export type LessonDefinition = Omit<Lesson, "id" | "courseSlug" | "order">;

export function defineLessons(courseSlug: string, definitions: LessonDefinition[]): Lesson[] {
  return definitions.map((definition, index) => ({
    ...definition,
    id: `${courseSlug}-${index + 1}`,
    courseSlug,
    order: index + 1,
  }));
}
