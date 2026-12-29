// Admin content-studio use cases (Phase 1).
//
// Lessons and exercises become first-class admin entities: an authorized
// admin can list, inspect, edit (with automatic pre-change snapshots in
// content_revisions), publish/unpublish and roll back. Publishing flips the
// public site over immediately (CONTENT_TAG revalidation in the actions
// layer); drafts never reach learners.
//
// The service is the only place that validates admin input; the repository
// only trusts already-validated patches. Persian error messages; internal
// details never leak.
import { can, type AdminPermission } from "@/server/authz/permissions";
import {
  COURSE_LANGUAGES,
  COURSE_LEVELS,
} from "@/lib/course-options";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { getRepositories } from "@/server/repositories";
import type {
  AdminExerciseDetail,
  AdminExerciseListResult,
  AdminExerciseRow,
  AdminLessonDetail,
  AdminLessonListResult,
  AdminLessonRow,
  ContentRevisionSummary,
  ContentStatus,
  LessonCodeExampleDTO,
  LessonPatch,
  ExercisePatch,
} from "@/server/repositories/types";
import { CONTENT_STATUSES } from "@/server/repositories/types";

export const ADMIN_CONTENT_PAGE_SIZE = 20;
const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE = 10_000;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,118}[a-z0-9]$/;
const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 100_000;
const MAX_SHORT_TEXT = 2_000;
const MAX_LONG_TEXT = 5_000;
const MAX_CODE_LENGTH = 50_000;
const MAX_LIST_ITEMS = 20;
const MAX_MISTAKES = 20;
const MAX_DURATION_MINUTES = 100_000;
const MAX_ORDER_INDEX = 10_000;

export const ADMIN_CONTENT_STATUSES = ["all", ...CONTENT_STATUSES] as const;
export const CONTENT_STATUS_FILTERS = ADMIN_CONTENT_STATUSES;
export const EXERCISE_DIFFICULTIES = ["easy", "challenge"] as const;

export class AdminContentInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminContentInputError";
  }
}

export class AdminContentPermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminContentPermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminContentPermissionError(permission);
}

export function parseContentSlug(raw: unknown, label: string): string {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!SLUG_PATTERN.test(value)) throw new AdminContentInputError(`شناسه (slug) ${label} معتبر نیست.`);
  return value;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

export interface AdminLessonListFilters {
  search: string;
  status: "all" | ContentStatus;
  courseSlug: string | null;
  page: number;
}

function parseSharedListQuery(params: RawSearchParams) {
  const search = firstValue(params.q).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (search.length > MAX_SEARCH_LENGTH) {
    throw new AdminContentInputError(`عبارت جست‌وجو حداکثر ${MAX_SEARCH_LENGTH} نویسه می‌تواند باشد.`);
  }

  const statusRaw = firstValue(params.status).trim();
  let status: "all" | ContentStatus = "all";
  if (statusRaw) {
    if (statusRaw === "all" || (CONTENT_STATUSES as readonly string[]).includes(statusRaw)) {
      status = statusRaw as "all" | ContentStatus;
    } else {
      throw new AdminContentInputError("وضعیت انتخاب‌شده معتبر نیست.");
    }
  }

  const courseRaw = firstValue(params.course).trim().toLowerCase();
  const courseSlug = courseRaw ? parseContentSlug(courseRaw, "دوره") : null;

  const pageRaw = firstValue(params.page).trim();
  let page = 1;
  if (pageRaw) {
    if (!/^\d{1,5}$/.test(pageRaw)) throw new AdminContentInputError("شماره صفحه معتبر نیست.");
    page = Math.min(Math.max(Number(pageRaw), 1), MAX_PAGE);
  }

  return { search, status, courseSlug, page, pageSize: ADMIN_CONTENT_PAGE_SIZE };
}

export function parseAdminLessonListQuery(params: RawSearchParams): AdminLessonListFilters & { pageSize: number } {
  return parseSharedListQuery(params);
}

export function parseAdminExerciseListQuery(params: RawSearchParams): AdminLessonListFilters & { pageSize: number } {
  return parseSharedListQuery(params);
}

export interface AdminLessonListPage extends AdminLessonListResult {
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminExerciseListPage extends AdminExerciseListResult {
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listAdminLessons(actor: AuthorizedAdmin, params: RawSearchParams): Promise<AdminLessonListPage> {
  assertCan(actor, "admin:content:view");
  const query = parseAdminLessonListQuery(params);
  const { items, total } = await getRepositories().adminContent.listLessons(query);
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function listAdminExercises(actor: AuthorizedAdmin, params: RawSearchParams): Promise<AdminExerciseListPage> {
  assertCan(actor, "admin:content:view");
  const query = parseAdminExerciseListQuery(params);
  const { items, total } = await getRepositories().adminContent.listExercises(query);
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function getAdminLesson(
  actor: AuthorizedAdmin,
  courseSlugRaw: unknown,
  lessonSlugRaw: unknown,
): Promise<(AdminLessonDetail & { revisions: ContentRevisionSummary[] }) | null> {
  assertCan(actor, "admin:content:view");
  const courseSlug = parseContentSlug(courseSlugRaw, "دوره");
  const lessonSlug = parseContentSlug(lessonSlugRaw, "درس");
  const repo = getRepositories().adminContent;
  const lesson = await repo.getLesson(courseSlug, lessonSlug);
  if (!lesson) return null;
  const revisions = await repo.listRevisions("lesson", `${courseSlug}/${lessonSlug}`, 20);
  return { ...lesson, revisions };
}

export async function getAdminExercise(
  actor: AuthorizedAdmin,
  slugRaw: unknown,
): Promise<(AdminExerciseDetail & { revisions: ContentRevisionSummary[] }) | null> {
  assertCan(actor, "admin:content:view");
  const slug = parseContentSlug(slugRaw, "تمرین");
  const repo = getRepositories().adminContent;
  const exercise = await repo.getExercise(slug);
  if (!exercise) return null;
  const revisions = await repo.listRevisions("exercise", slug, 20);
  return { ...exercise, revisions };
}

/* ---------- Input validation for writes ---------- */

function cleanText(raw: unknown, max: number, { collapseWhitespace = false } = {}): string {
  if (typeof raw !== "string") return "";
  const stripped = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  const collapsed = collapseWhitespace ? stripped.replace(/\s+/g, " ") : stripped;
  return collapsed.trim().slice(0, max);
}

function requireTitle(raw: unknown): string {
  const title = cleanText(raw, MAX_TITLE_LENGTH + 1, { collapseWhitespace: true });
  if (title.length < 3 || title.length > MAX_TITLE_LENGTH) {
    throw new AdminContentInputError(`عنوان باید بین ۳ تا ${MAX_TITLE_LENGTH} نویسه باشد.`);
  }
  return title;
}

function optionalShortText(raw: unknown, max: number = MAX_LONG_TEXT): string {
  return cleanText(raw, max);
}

function optionalSlugRef(raw: unknown): string {
  const value = cleanText(raw, 120).toLowerCase();
  if (!value) return "";
  if (!/^[a-z0-9][a-z0-9-]{0,118}[a-z0-9]$/.test(value)) {
    throw new AdminContentInputError("شناسه ارجاع داده‌شده معتبر نیست.");
  }
  return value;
}

function nullableSlugRef(raw: unknown): string | null {
  const value = optionalSlugRef(raw);
  return value === "" ? null : value;
}

/** Textarea → list of lines. Empties dropped, each line length-capped. Arrays are accepted too (API callers). */
function linesFromTextarea(raw: unknown, { maxItems = MAX_LIST_ITEMS, maxLength = 500 } = {}): string[] {
  const fromString = (value: string) =>
    value
      .split(/\r?\n/)
      .map((line) => line.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength))
      .filter((line) => line.length > 0)
      .slice(0, maxItems);
  if (typeof raw === "string") return fromString(raw);
  if (Array.isArray(raw)) {
    return raw
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength))
      .filter((line) => line.length > 0)
      .slice(0, maxItems);
  }
  throw new AdminContentInputError("مقدار فهرست نامعتبر است.");
}

function boundedInt(raw: unknown, min: number, max: number, label: string): number {
  const text = typeof raw === "string" || typeof raw === "number" ? String(raw).trim() : "";
  if (!/^\d{1,7}$/.test(text)) throw new AdminContentInputError(`${label} معتبر نیست.`);
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new AdminContentInputError(`${label} معتبر نیست.`);
  }
  return value;
}

function parseCodeExampleInput(
  prefix: "codeExample" | "secondCodeExample",
  input: Record<string, unknown>,
): LessonCodeExampleDTO {
  const language = cleanText(input[`${prefix}.language`], 40) || "text";
  const code = typeof input[`${prefix}.code`] === "string" ? (input[`${prefix}.code`] as string).slice(0, MAX_CODE_LENGTH) : "";
  const caption = cleanText(input[`${prefix}.caption`], 300);
  const example: LessonCodeExampleDTO = { language, code, caption };
  const explanation = cleanText(input[`${prefix}.explanation`], MAX_LONG_TEXT);
  const expectedOutput = cleanText(input[`${prefix}.expectedOutput`], MAX_SHORT_TEXT);
  const outputPreview = cleanText(input[`${prefix}.outputPreview`], MAX_SHORT_TEXT);
  const previewHtml = typeof input[`${prefix}.previewHtml`] === "string" ? (input[`${prefix}.previewHtml`] as string).slice(0, MAX_CODE_LENGTH) : "";
  if (explanation) example.explanation = explanation;
  if (expectedOutput) example.expectedOutput = expectedOutput;
  if (outputPreview) example.outputPreview = outputPreview;
  if (previewHtml) example.previewHtml = previewHtml;
  return example;
}

export interface LessonWriteInput {
  title?: unknown;
  orderIndex?: unknown;
  durationMinutes?: unknown;
  content?: unknown;
  whyItMatters?: unknown;
  prerequisites?: unknown;
  nextLessonHint?: unknown;
  relatedLessonSlug?: unknown;
  relatedCourseSlug?: unknown;
  keyPoints?: unknown; // textarea
  stuckHints?: unknown; // textarea
  mistakesJson?: unknown; // JSON textarea: [{mistake,why,fix}]
  codeExampleLanguage?: unknown;
  [key: string]: unknown; // dotted code-example keys read via parseCodeExampleInput
}

function parseMistakesInput(raw: unknown): Array<{ mistake: string; why: string; fix: string }> {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AdminContentInputError("ساختار اشتباه‌های رایج معتبر نیست (JSON).");
  }
  if (!Array.isArray(parsed)) {
    throw new AdminContentInputError("اشتباه‌های رایج باید یک آرایه JSON باشد.");
  }
  const mistakes: Array<{ mistake: string; why: string; fix: string }> = [];
  for (const entry of parsed.slice(0, MAX_MISTAKES)) {
    if (!entry || typeof entry !== "object") {
      throw new AdminContentInputError("ساختار هر اشتباه باید {mistake, why, fix} باشد.");
    }
    const record = entry as Record<string, unknown>;
    const mistake = cleanText(record.mistake, MAX_LONG_TEXT);
    const why = cleanText(record.why, MAX_LONG_TEXT);
    const fix = cleanText(record.fix, MAX_LONG_TEXT);
    if (!mistake) throw new AdminContentInputError("هر اشتباه به متن «اشتباه» نیاز دارد.");
    mistakes.push({ mistake, why, fix });
  }
  return mistakes;
}

/** Builds a validated LessonPatch from dotted form keys. `null` values mean "field not submitted" (skipped). */
export function parseLessonPatch(input: LessonWriteInput): LessonPatch {
  const patch: LessonPatch = {};

  if (input.title !== undefined && input.title !== null) patch.title = requireTitle(input.title);
  if (input.orderIndex !== undefined && input.orderIndex !== null) {
    patch.orderIndex = boundedInt(input.orderIndex, 1, MAX_ORDER_INDEX, "ترتیب درس");
  }
  if (input.durationMinutes !== undefined && input.durationMinutes !== null) {
    patch.durationMinutes = boundedInt(input.durationMinutes, 1, MAX_DURATION_MINUTES, "مدت درس (دقیقه)");
  }
  if (input.content !== undefined) {
    const content = typeof input.content === "string" ? input.content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() : "";
    if (content.length < 10 || content.length > MAX_CONTENT_LENGTH) {
      throw new AdminContentInputError(`متن درس باید بین ۱۰ تا ${MAX_CONTENT_LENGTH} نویسه باشد.`);
    }
    patch.content = content;
  }
  if (input.whyItMatters !== undefined) patch.whyItMatters = optionalShortText(input.whyItMatters, MAX_LONG_TEXT);
  if (input.prerequisites !== undefined) patch.prerequisites = optionalShortText(input.prerequisites, MAX_SHORT_TEXT);
  if (input.nextLessonHint !== undefined) patch.nextLessonHint = optionalShortText(input.nextLessonHint, 500);
  if (input.relatedLessonSlug !== undefined) patch.relatedLessonSlug = optionalSlugRef(input.relatedLessonSlug);
  if (input.relatedCourseSlug !== undefined) patch.relatedCourseSlug = nullableSlugRef(input.relatedCourseSlug);
  if (input.keyPoints !== undefined) patch.keyPoints = linesFromTextarea(input.keyPoints, { maxItems: 12, maxLength: 500 });
  if (input.stuckHints !== undefined) patch.stuckHints = linesFromTextarea(input.stuckHints, { maxItems: 12, maxLength: 500 });
  if (input.mistakesJson !== undefined) patch.mistakes = parseMistakesInput(input.mistakesJson);

  if (Object.prototype.hasOwnProperty.call(input, "codeExample.language") || Object.prototype.hasOwnProperty.call(input, "codeExample.code")) {
    patch.codeExample = parseCodeExampleInput("codeExample", input);
  }
  if (Object.prototype.hasOwnProperty.call(input, "secondCodeExample.language") || Object.prototype.hasOwnProperty.call(input, "secondCodeExample.code")) {
    patch.secondCodeExample = parseCodeExampleInput("secondCodeExample", input);
  }

  return patch;
}

export interface ExerciseWriteInput {
  title?: unknown;
  description?: unknown;
  language?: unknown;
  level?: unknown;
  difficulty?: unknown;
  runnerAvailable?: unknown; // checkbox: "on" | "true" | boolean | undefined
  steps?: unknown; // textarea
  starterCode?: unknown;
  expectedHint?: unknown;
  hint?: unknown;
}

export function parseExercisePatch(input: ExerciseWriteInput): ExercisePatch {
  const patch: ExercisePatch = {};

  if (input.title !== undefined && input.title !== null) patch.title = requireTitle(input.title);
  if (input.description !== undefined) {
    const description = optionalShortText(input.description, MAX_LONG_TEXT);
    if (description.length < 10) {
      throw new AdminContentInputError("توضیح تمرین باید حداقل ۱۰ نویسه باشد.");
    }
    patch.description = description;
  }
  if (input.language !== undefined) {
    const language = optionalShortText(input.language, 40).toLowerCase();
    if (!(COURSE_LANGUAGES as readonly string[]).includes(language)) {
      throw new AdminContentInputError("زبان تمرین معتبر نیست.");
    }
    patch.language = language;
  }
  if (input.level !== undefined) {
    const level = optionalShortText(input.level, 20).toLowerCase();
    if (!(COURSE_LEVELS as readonly string[]).some((known) => known === level)) {
      throw new AdminContentInputError("سطح تمرین معتبر نیست.");
    }
    patch.level = level;
  }
  if (input.difficulty !== undefined) {
    const difficulty = optionalShortText(input.difficulty, 20).toLowerCase();
    if (!(EXERCISE_DIFFICULTIES as readonly string[]).includes(difficulty)) {
      throw new AdminContentInputError("دشواری تمرین معتبر نیست.");
    }
    patch.difficulty = difficulty;
  }
  if (input.runnerAvailable !== undefined) {
    const raw = input.runnerAvailable;
    patch.runnerAvailable = raw === true || raw === "on" || raw === "true";
  }
  if (input.steps !== undefined) patch.steps = linesFromTextarea(input.steps, { maxItems: MAX_LIST_ITEMS, maxLength: 500 });
  if (input.starterCode !== undefined && typeof input.starterCode === "string") {
    patch.starterCode = input.starterCode.slice(0, MAX_CODE_LENGTH);
  }
  if (input.expectedHint !== undefined) patch.expectedHint = optionalShortText(input.expectedHint, MAX_SHORT_TEXT);
  if (input.hint !== undefined) {
    const hint = optionalShortText(input.hint, MAX_SHORT_TEXT);
    patch.hint = hint === "" ? null : hint;
  }

  return patch;
}

/* ---------- Mutation outcomes ---------- */

export type AdminContentOutcome =
  | { ok: true; changed: boolean; message: string }
  | { ok: false; reason: "not_found" | "slug_taken" | "entity_mismatch" | "validation" | "invalid_transition"; message: string };

const DENIAL_MESSAGES = {
  not_found: "محتوای موردنظر پیدا نشد.",
  slug_taken: "این شناسه (slug) قبلاً استفاده شده است.",
  entity_mismatch: "بازبینی با این موجودیت هم‌خوانی ندارد.",
  validation: "ورودی نامعتبر است.",
  invalid_transition: "این تغییر وضعیت در چرخه انتشار مجاز نیست (پیش‌نویس → بازبینی → تأیید → انتشار).",
} as const;

export interface LessonDraftInput {
  courseSlug: unknown;
  slug: unknown;
  title: unknown;
}

export function parseLessonDraftInput(input: LessonDraftInput): { courseSlug: string; slug: string; title: string } {
  const courseSlug = parseContentSlug(input.courseSlug, "دوره");
  const slug = parseContentSlug(input.slug, "درس");
  const title = requireTitle(input.title);
  return { courseSlug, slug, title };
}

export interface ExerciseDraftInput {
  courseSlug: unknown;
  slug: unknown;
  title: unknown;
}

export function parseExerciseDraftInput(input: ExerciseDraftInput): { courseSlug: string; slug: string; title: string } {
  const courseSlug = parseContentSlug(input.courseSlug, "دوره");
  const slug = parseContentSlug(input.slug, "تمرین");
  const title = requireTitle(input.title);
  return { courseSlug, slug, title };
}

export async function createLessonDraft(actor: AuthorizedAdmin, input: LessonDraftInput): Promise<AdminContentOutcome> {
  assertCan(actor, "admin:content:manage");
  const parsed = parseLessonDraftInput(input);
  const result = await getRepositories().adminContent.createLessonDraft({ actorId: actor.userId, ...parsed });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return { ok: true, changed: true, message: "پیش‌نویس درس ساخته شد؛ پس از تکمیل محتوا می‌توانید آن را منتشر کنید." };
}

export async function createExerciseDraft(actor: AuthorizedAdmin, input: ExerciseDraftInput): Promise<AdminContentOutcome> {
  assertCan(actor, "admin:content:manage");
  const parsed = parseExerciseDraftInput(input);
  const result = await getRepositories().adminContent.createExerciseDraft({ actorId: actor.userId, ...parsed });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return { ok: true, changed: true, message: "پیش‌نویس تمرین ساخته شد؛ پس از تکمیل محتوا می‌توانید آن را منتشر کنید." };
}

export async function updateLesson(
  actor: AuthorizedAdmin,
  input: { courseSlug: unknown; lessonSlug: unknown; patch: LessonWriteInput; note?: string },
): Promise<AdminContentOutcome> {
  assertCan(actor, "admin:content:manage");
  const courseSlug = parseContentSlug(input.courseSlug, "دوره");
  const lessonSlug = parseContentSlug(input.lessonSlug, "درس");
  const patch = parseLessonPatch(input.patch);
  if (Object.keys(patch).length === 0) {
    return { ok: false, reason: "validation", message: "هیچ تغییری برای ثبت وجود ندارد." };
  }
  const note = input.note ? cleanText(input.note, 300) : undefined;
  const result = await getRepositories().adminContent.updateLesson({ actorId: actor.userId, courseSlug, lessonSlug, patch, note });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return {
    ok: true,
    changed: result.changed,
    message: result.changed ? "تغییرات درس ذخیره شد (نسخه قبلی در تاریخچه بازبینی‌ها ثبت شد)." : "محتوایی برای ذخیره تغییر نکرده بود.",
  };
}

export async function updateExercise(
  actor: AuthorizedAdmin,
  input: { slug: unknown; patch: ExerciseWriteInput; note?: string },
): Promise<AdminContentOutcome> {
  assertCan(actor, "admin:content:manage");
  const slug = parseContentSlug(input.slug, "تمرین");
  const patch = parseExercisePatch(input.patch);
  if (Object.keys(patch).length === 0) {
    return { ok: false, reason: "validation", message: "هیچ تغییری برای ثبت وجود ندارد." };
  }
  const note = input.note ? cleanText(input.note, 300) : undefined;
  const result = await getRepositories().adminContent.updateExercise({ actorId: actor.userId, slug, patch, note });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return {
    ok: true,
    changed: result.changed,
    message: result.changed ? "تغییرات تمرین ذخیره شد (نسخه قبلی در تاریخچه بازبینی‌ها ثبت شد)." : "محتوایی برای ذخیره تغییر نکرده بود.",
  };
}

/**
 * Content Studio lifecycle operations. The target status alone is ambiguous
 * (reject/revise/unpublish all land on `draft`), so the UI sends the operation
 * and each operation maps to exactly one target status + one required
 * permission: authors (content:manage) submit and pull back; reviewers
 * (content:review) approve, reject and publish. The repository re-validates
 * the from→to transition inside the write transaction.
 */
export type ContentOperation = "submit_review" | "approve" | "reject" | "publish" | "revise" | "unpublish";

export const CONTENT_OPERATIONS: Readonly<
  Record<ContentOperation, { status: ContentStatus; permission: AdminPermission }>
> = {
  submit_review: { status: "in_review", permission: "admin:content:manage" },
  approve: { status: "approved", permission: "admin:content:review" },
  reject: { status: "draft", permission: "admin:content:review" },
  publish: { status: "published", permission: "admin:content:review" },
  revise: { status: "draft", permission: "admin:content:manage" },
  unpublish: { status: "draft", permission: "admin:content:manage" },
};

function parseContentOperation(raw: unknown): ContentOperation {
  if (typeof raw !== "string" || !(raw in CONTENT_OPERATIONS)) {
    throw new AdminContentInputError("عملیات انتخاب‌شده معتبر نیست.");
  }
  return raw as ContentOperation;
}

const CONTENT_OPERATION_MESSAGES: Record<"lesson" | "exercise", Record<ContentOperation, string>> = {
  lesson: {
    submit_review: "درس برای بازبینی ارسال شد؛ پس از تأیید بازبین قابل انتشار است.",
    approve: "درس تأیید شد و اکنون قابل انتشار است.",
    reject: "درس به پیش‌نویس بازگشت؛ نویسنده می‌تواند اصلاح و دوباره ارسال کند.",
    publish: "درس منتشر شد و برای یادگیرندگان نمایش داده می‌شود.",
    revise: "درس برای بازبینی مجدد به پیش‌نویس بازگشت.",
    unpublish: "درس از انتشار خارج شد (پیش‌نویس) و دیگر نمایش داده نمی‌شود.",
  },
  exercise: {
    submit_review: "تمرین برای بازبینی ارسال شد؛ پس از تأیید بازبین قابل انتشار است.",
    approve: "تمرین تأیید شد و اکنون قابل انتشار است.",
    reject: "تمرین به پیش‌نویس بازگشت؛ نویسنده می‌تواند اصلاح و دوباره ارسال کند.",
    publish: "تمرین منتشر شد و در فهرست عمومی نمایش داده می‌شود.",
    revise: "تمرین برای بازبینی مجدد به پیش‌نویس بازگشت.",
    unpublish: "تمرین از انتشار خارج شد (پیش‌نویس) و دیگر نمایش داده نمی‌شود.",
  },
};

export async function setLessonStatus(
  actor: AuthorizedAdmin,
  input: { courseSlug: unknown; lessonSlug: unknown; operation: unknown },
): Promise<AdminContentOutcome> {
  const operation = parseContentOperation(input.operation);
  const { status, permission } = CONTENT_OPERATIONS[operation];
  assertCan(actor, permission);
  const courseSlug = parseContentSlug(input.courseSlug, "دوره");
  const lessonSlug = parseContentSlug(input.lessonSlug, "درس");
  const result = await getRepositories().adminContent.setLessonStatus({ actorId: actor.userId, courseSlug, lessonSlug, status });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return { ok: true, changed: result.changed, message: CONTENT_OPERATION_MESSAGES.lesson[operation] };
}

export async function setExerciseStatus(
  actor: AuthorizedAdmin,
  input: { slug: unknown; operation: unknown },
): Promise<AdminContentOutcome> {
  const operation = parseContentOperation(input.operation);
  const { status, permission } = CONTENT_OPERATIONS[operation];
  assertCan(actor, permission);
  const slug = parseContentSlug(input.slug, "تمرین");
  const result = await getRepositories().adminContent.setExerciseStatus({ actorId: actor.userId, slug, status });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return { ok: true, changed: result.changed, message: CONTENT_OPERATION_MESSAGES.exercise[operation] };
}

/** Rolls a lesson/exercise back to an earlier snapshot. The pre-rollback state is itself snapshotted first. */
export async function restoreContentRevision(
  actor: AuthorizedAdmin,
  input: { revisionId: unknown },
): Promise<AdminContentOutcome & { restoredFrom?: number }> {
  assertCan(actor, "admin:content:manage");
  const raw = typeof input.revisionId === "string" || typeof input.revisionId === "number" ? String(input.revisionId).trim() : "";
  if (!/^\d{1,10}$/.test(raw)) throw new AdminContentInputError("شناسه بازبینی معتبر نیست.");
  const revisionId = Number(raw);
  if (!Number.isSafeInteger(revisionId) || revisionId <= 0) {
    throw new AdminContentInputError("شناسه بازبینی معتبر نیست.");
  }
  const result = await getRepositories().adminContent.restoreRevision({ actorId: actor.userId, revisionId });
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return {
    ok: true,
    changed: true,
    restoredFrom: result.restoredFrom,
    message: `محتوا به بازبینی #${result.restoredFrom} بازگردانده شد (نسخه پیش از بازگردانی نیز در تاریخچه ثبت شد).`,
  };
}

/** Course options for the content-studio filter/create dropdowns (DB-backed; file fallback). */
export async function listAdminCourseOptions(actor: AuthorizedAdmin): Promise<Array<{ slug: string; title: string }>> {
  assertCan(actor, "admin:content:view");
  try {
    const { items } = await getRepositories().adminCourses.listCourses({
      search: "",
      status: "all",
      sort: "order",
      page: 1,
      pageSize: 10_000,
    });
    return items.map((course) => ({ slug: course.slug, title: course.title }));
  } catch {
    // Legacy driver or DB hiccup: the filter stays usable with bundled content.
    const { courses } = await import("@/content/courses/courses");
    return [...courses].sort((a, b) => a.order - b.order).map((course) => ({ slug: course.slug, title: course.title }));
  }
}
