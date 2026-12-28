// Admin course-management use cases (Phase 1, Stage "courses").
//
// Layering mirrors admin-users.ts: pages/actions/routes call these functions
// with an AuthorizedAdmin from the server guard; each function re-checks the
// fine-grained permission, validates every input against an allowlist and
// delegates writes to the repository (transaction + advisory lock + audit).
// Nothing here trusts client input beyond validating its shape.
import { can, type AdminPermission } from "@/server/authz/permissions";
import {
  COURSE_LANGUAGES as COURSE_LANGUAGE_OPTIONS,
  COURSE_LEVELS as COURSE_LEVEL_OPTIONS,
  type CourseLanguageOption as CourseLanguageOptionShared,
  type CourseLevelOption as CourseLevelOptionShared,
} from "@/lib/course-options";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { courses as fileCourses } from "@/content/courses/courses";
import { getRepositories } from "@/server/repositories";
import type {
  AdminCourseDetail,
  AdminCourseListResult,
  AdminCourseMutationResult,
  AdminCourseRow,
  AdminCourseSort,
  AdminCourseStatusFilter,
} from "@/server/repositories";

export const ADMIN_COURSES_PAGE_SIZE = 20;
const MAX_SEARCH_LENGTH = 100;
const MAX_PAGE = 10_000;
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_DURATION_MINUTES = 100_000;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

/** Course languages/levels offered by the product (mirrors src/types). Re-exported from the shared options module. */
export const COURSE_LANGUAGES = COURSE_LANGUAGE_OPTIONS;
export type CourseLanguageOption = CourseLanguageOptionShared;
export const COURSE_LEVELS = COURSE_LEVEL_OPTIONS;
export type CourseLevelOption = CourseLevelOptionShared;

export class AdminCourseInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminCourseInputError";
  }
}

export class AdminCoursePermissionError extends Error {
  constructor(permission: AdminPermission) {
    super(`missing permission: ${permission}`);
    this.name = "AdminCoursePermissionError";
  }
}

function assertCan(actor: AuthorizedAdmin, permission: AdminPermission): void {
  if (!can(actor.roles, permission)) throw new AdminCoursePermissionError(permission);
}

export const ADMIN_COURSE_SORTS = ["order", "newest", "oldest", "title"] as const satisfies readonly AdminCourseSort[];
export const ADMIN_COURSE_STATUSES = ["all", "published", "draft"] as const satisfies readonly AdminCourseStatusFilter[];
const FILE_SLUGS = new Set(fileCourses.map((course) => course.slug));

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  const picked = Array.isArray(value) ? value[0] : value;
  return typeof picked === "string" ? picked : "";
}

export interface AdminCourseListFilters {
  search: string;
  status: string;
  sort: string;
  page: number;
}

export interface ParsedAdminCourseListQuery {
  sort: AdminCourseSort;
  search: string;
  status: AdminCourseStatusFilter;
  page: number;
  pageSize: number;
}

export function parseAdminCourseListQuery(params: RawSearchParams): ParsedAdminCourseListQuery {
  const search = firstValue(params.q).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (search.length > MAX_SEARCH_LENGTH) {
    throw new AdminCourseInputError(`عبارت جست‌وجو حداکثر ${MAX_SEARCH_LENGTH} نویسه می‌تواند باشد.`);
  }

  const statusRaw = firstValue(params.status).trim();
  let status: AdminCourseStatusFilter = "all";
  if (statusRaw) {
    const match = (ADMIN_COURSE_STATUSES as readonly string[]).find((known) => known === statusRaw);
    if (!match) throw new AdminCourseInputError("وضعیت انتخاب‌شده معتبر نیست.");
    status = match as AdminCourseStatusFilter;
  }

  const sortRaw = firstValue(params.sort).trim();
  let sort: AdminCourseSort = "order";
  if (sortRaw) {
    const match = (ADMIN_COURSE_SORTS as readonly string[]).find((known) => known === sortRaw);
    if (!match) throw new AdminCourseInputError("ترتیب انتخاب‌شده معتبر نیست.");
    sort = match as AdminCourseSort;
  }

  const pageRaw = firstValue(params.page).trim();
  let page = 1;
  if (pageRaw) {
    if (!/^\d{1,5}$/.test(pageRaw)) throw new AdminCourseInputError("شماره صفحه معتبر نیست.");
    page = Math.min(Math.max(Number(pageRaw), 1), MAX_PAGE);
  }

  return { search, sort, status, page, pageSize: ADMIN_COURSES_PAGE_SIZE };
}

/** Validates a course slug coming from the URL or a form. Lowercase URL-safe only. */
export function parseCourseSlug(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!SLUG_PATTERN.test(value)) throw new AdminCourseInputError("شناسه (slug) دوره معتبر نیست.");
  return value;
}

export interface AdminCourseListPage extends AdminCourseListResult {
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listAdminCourses(actor: AuthorizedAdmin, params: RawSearchParams): Promise<AdminCourseListPage> {
  assertCan(actor, "admin:courses:view");
  const query = parseAdminCourseListQuery(params);
  const { items, total } = await getRepositories().adminCourses.listCourses({
    search: query.search,
    status: query.status,
    sort: query.sort,
    page: query.page,
    pageSize: query.pageSize,
  });
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

/** One finding from the per-course health check. `kind` is a stable identifier for tests/UI. */
export interface CourseHealthFinding {
  kind:
    | "published_without_lessons"
    | "draft_without_lessons"
    | "lesson_count_mismatch"
    | "duplicate_order"
    | "missing_prerequisite"
    | "missing_next_course"
    | "not_in_content_files"
    | "empty_final_project";
  severity: "error" | "warning" | "info";
  message: string;
}

export interface AdminCourseHealth {
  findings: CourseHealthFinding[];
}

/**
 * Computes objective, data-driven findings for a course. Every finding is
 * derived from the DB row/counts or from the content files themselves —
 * nothing is estimated. When `siblings` is omitted the duplicate-order check
 * is skipped (callers that list all courses pass it; the detail page does too).
 */
export function evaluateCourseHealth(
  course: AdminCourseRow | AdminCourseDetail,
  siblings?: ReadonlyArray<Pick<AdminCourseRow, "slug" | "order">>,
  knownSlugs?: ReadonlySet<string>,
): CourseHealthFinding[] {
  const findings: CourseHealthFinding[] = [];
  const slugs = knownSlugs ?? new Set([...FILE_SLUGS, ...(siblings?.map((sibling) => sibling.slug) ?? [])]);

  if (course.lessonCountActual === 0) {
    findings.push(
      course.published
        ? {
            kind: "published_without_lessons",
            severity: "error",
            message: "دوره منتشر شده اما هیچ درسی در پایگاه داده ندارد؛ برای کاربران صفحه خالی نمایش داده می‌شود.",
          }
        : {
            kind: "draft_without_lessons",
            severity: "warning",
            message: "دوره پیش‌نویس است و هنوز درسی ندارد؛ تا افزودن درس آن را منتشر نکنید.",
          },
    );
  }

  if (course.lessonCount !== course.lessonCountActual) {
    findings.push({
      kind: "lesson_count_mismatch",
      severity: "info",
      message: `تعداد درس ذخیره‌شده (${course.lessonCount}) با تعداد واقعی ردیف‌های درس (${course.lessonCountActual}) برابر نیست؛ در همگام‌سازی بعدی محتوا اصلاح می‌شود.`,
    });
  }

  if (siblings) {
    const duplicate = siblings.some((sibling) => sibling.slug !== course.slug && sibling.order === course.order);
    if (duplicate) {
      findings.push({
        kind: "duplicate_order",
        severity: "warning",
        message: "ترتیب نمایشی این دوره با دوره‌ی دیگری برابر است؛ برای نمایش پایدار، ترتیب‌ها را یکتا کنید.",
      });
    }
  }

  for (const prerequisite of course.prerequisiteCourseSlugs) {
    if (!slugs.has(prerequisite)) {
      findings.push({
        kind: "missing_prerequisite",
        severity: "error",
        message: `پیش‌نیاز «${prerequisite}» در پایگاه داده یا فایل‌های محتوا پیدا نشد.`,
      });
    }
  }

  if (course.nextCourseSlug && !slugs.has(course.nextCourseSlug)) {
    findings.push({
      kind: "missing_next_course",
      severity: "warning",
      message: `دوره‌ی بعدی «${course.nextCourseSlug}» پیدا نشد؛ لینک ادامه در صفحه دوره نمایش داده نمی‌شود.`,
    });
  }

  if (!FILE_SLUGS.has(course.slug)) {
    findings.push({
      kind: "not_in_content_files",
      severity: "info",
      message: "این دوره فقط در پایگاه داده ساخته شده و در فایل‌های محتوای مخزن وجود ندارد (محتوای درس‌ها باید جداگانه افزوده شود).",
    });
  }

  const finalProject = course.finalProject;
  const hasFinalProject =
    finalProject &&
    typeof finalProject === "object" &&
    typeof (finalProject as { title?: unknown }).title === "string" &&
    Boolean((finalProject as { title: string }).title.trim());
  if (!hasFinalProject) {
    findings.push({
      kind: "empty_final_project",
      severity: "info",
      message: "پروژه پایانی برای این دوره تعریف نشده است.",
    });
  }

  return findings;
}

export interface AdminCourseDetailResult {
  course: AdminCourseDetail;
  health: CourseHealthFinding[];
}

export async function getAdminCourse(actor: AuthorizedAdmin, rawSlug: unknown): Promise<AdminCourseDetailResult | null> {
  assertCan(actor, "admin:courses:view");
  const slug = parseCourseSlug(rawSlug);
  const repo = getRepositories().adminCourses;
  const course = await repo.getCourse(slug);
  if (!course) return null;
  // Sibling orders + every known slug power the health check (cheap: one list call).
  const { items: siblings } = await repo.listCourses({ search: "", status: "all", sort: "order", page: 1, pageSize: 10_000 });
  const health = evaluateCourseHealth(
    course,
    siblings.map((sibling) => ({ slug: sibling.slug, order: sibling.order })),
    new Set(siblings.map((sibling) => sibling.slug)),
  );
  return { course, health };
}

export type AdminCourseChangeOutcome =
  | { ok: true; changed: boolean; course: AdminCourseRow; message: string }
  | { ok: false; reason: "not_found" | "slug_taken" | "no_neighbor" | "validation"; message: string };

const DENIAL_MESSAGES = {
  not_found: "دوره پیدا نشد.",
  slug_taken: "این شناسه (slug) قبلاً استفاده شده است.",
  no_neighbor: "دوره در انتهای فهرست است و جابجایی ممکن نیست.",
  validation: "ورودی نامعتبر است.",
} as const;

function toOutcome(result: AdminCourseMutationResult, message: (changed: boolean) => string): AdminCourseChangeOutcome {
  if (!result.ok) return { ok: false, reason: result.reason, message: DENIAL_MESSAGES[result.reason] };
  return { ok: true, changed: result.changed, course: result.course, message: message(result.changed) };
}

/** Publishes or unpublishes a course. Publication changes are audited in the repository. */
export async function setCoursePublished(
  actor: AuthorizedAdmin,
  input: { slug: unknown; published: boolean },
): Promise<AdminCourseChangeOutcome> {
  assertCan(actor, "admin:courses:manage");
  const slug = parseCourseSlug(input.slug);
  const result = await getRepositories().adminCourses.setPublished({ actorId: actor.userId, slug, published: input.published });
  return toOutcome(result, () =>
    input.published
      ? "دوره منتشر شد و در کاتالوگ عمومی نمایش داده می‌شود."
      : "دوره از انتشار خارج شد و دیگر در کاتالوگ عمومی نمایش داده نمی‌شود.",
  );
}

/** Moves a course one position up/down in the public ordering. */
export async function moveCourse(
  actor: AuthorizedAdmin,
  input: { slug: unknown; direction: "up" | "down" },
): Promise<AdminCourseChangeOutcome> {
  assertCan(actor, "admin:courses:manage");
  const slug = parseCourseSlug(input.slug);
  if (input.direction !== "up" && input.direction !== "down") {
    throw new AdminCourseInputError("جهت جابجایی نامعتبر است.");
  }
  const result = await getRepositories().adminCourses.move({ actorId: actor.userId, slug, direction: input.direction });
  return toOutcome(result, () => "ترتیب دوره بروزرسانی شد.");
}

export interface CreateCourseDraftInput {
  slug: unknown;
  title: unknown;
  description: unknown;
  language: unknown;
  level: unknown;
  durationMinutes: unknown;
}

/** Validates the create-draft form. Admin-created courses start unpublished and lessonless. */
export function parseCourseDraftInput(input: CreateCourseDraftInput) {
  const slug = parseCourseSlug(input.slug);

  const title = typeof input.title === "string" ? input.title.replace(/\s+/g, " ").trim() : "";
  if (title.length < 3 || title.length > MAX_TITLE_LENGTH) {
    throw new AdminCourseInputError(`عنوان دوره باید بین ۳ تا ${MAX_TITLE_LENGTH} نویسه باشد.`);
  }

  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length < 10 || description.length > MAX_DESCRIPTION_LENGTH) {
    throw new AdminCourseInputError(`توضیح دوره باید بین ۱۰ تا ${MAX_DESCRIPTION_LENGTH} نویسه باشد.`);
  }

  const language = typeof input.language === "string" ? input.language.trim() : "";
  if (!(COURSE_LANGUAGES as readonly string[]).includes(language)) {
    throw new AdminCourseInputError("زبان دوره معتبر نیست.");
  }

  const level = typeof input.level === "string" ? input.level.trim() : "";
  if (!(COURSE_LEVELS as readonly string[]).includes(level)) {
    throw new AdminCourseInputError("سطح دوره معتبر نیست.");
  }

  const durationRaw = typeof input.durationMinutes === "string" || typeof input.durationMinutes === "number"
    ? String(input.durationMinutes).trim()
    : "";
  if (!/^\d{1,6}$/.test(durationRaw)) {
    throw new AdminCourseInputError("مدت دوره (دقیقه) معتبر نیست.");
  }
  const durationMinutes = Number(durationRaw);
  if (!Number.isSafeInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > MAX_DURATION_MINUTES) {
    throw new AdminCourseInputError("مدت دوره (دقیقه) معتبر نیست.");
  }

  return { slug, title, description, language, level, durationMinutes };
}

/** Creates a minimal, unpublished draft course. It stays invisible until lessons exist and it is published. */
export async function createCourseDraft(
  actor: AuthorizedAdmin,
  input: CreateCourseDraftInput,
): Promise<AdminCourseChangeOutcome> {
  assertCan(actor, "admin:courses:manage");
  const parsed = parseCourseDraftInput(input);
  const result = await getRepositories().adminCourses.createDraft({ actorId: actor.userId, ...parsed });
  return toOutcome(result, () => "دوره پیش‌نویس ساخته شد؛ پس از افزودن درس‌ها می‌توانید آن را منتشر کنید.");
}
