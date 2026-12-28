// JSON column helpers for the content studio.
//
// The database stores the lesson/exercise payloads as JSON inside `text`
// columns (see docs/DATABASE.md). The PARSE side is deliberately lenient: a
// malformed column must never take the public site down — bad values become
// empty defaults and, for admin reads, the raw string stays inspectable.
// The VALIDATE side is strict: anything written through the admin studio is
// shape-checked before it reaches the database.
import type { LessonCodeExampleDTO } from "@/server/repositories/types";

export interface CommonMistakeDTO {
  mistake: string;
  why: string;
  fix: string;
}

export function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string");
  } catch {
    return [];
  }
}

export function parseCommonMistakes(raw: string | null | undefined): CommonMistakeDTO[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: CommonMistakeDTO[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const { mistake, why, fix } = entry as Record<string, unknown>;
      out.push({
        mistake: typeof mistake === "string" ? mistake : "",
        why: typeof why === "string" ? why : "",
        fix: typeof fix === "string" ? fix : "",
      });
    }
    return out;
  } catch {
    return [];
  }
}

const EMPTY_EXAMPLE: LessonCodeExampleDTO = { language: "text", code: "", caption: "" };

export function parseCodeExample(raw: string | null | undefined): LessonCodeExampleDTO {
  if (!raw) return { ...EMPTY_EXAMPLE };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ...EMPTY_EXAMPLE };
    const record = parsed as Record<string, unknown>;
    const example: LessonCodeExampleDTO = {
      language: typeof record.language === "string" ? record.language : "text",
      code: typeof record.code === "string" ? record.code : "",
      caption: typeof record.caption === "string" ? record.caption : "",
    };
    for (const key of ["explanation", "expectedOutput", "outputPreview", "previewHtml"] as const) {
      const value = record[key];
      if (typeof value === "string") example[key] = value;
    }
    return example;
  } catch {
    return { ...EMPTY_EXAMPLE };
  }
}

/** Lenient parse of the embedded lesson exercise list (read-only in admin). */
export function parseLessonExercises(raw: string | null | undefined): unknown[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function safeJsonParse(raw: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}
