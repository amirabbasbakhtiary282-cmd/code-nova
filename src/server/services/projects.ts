// Projects, portfolio & certificates service (Phase D).
//
// All input is validated here, at the trust boundary; ownership is enforced
// again in the repository. Certificates are issued ONLY when the learner has
// really completed every catalog lesson of the course (progress snapshot vs.
// catalog lessonCount) — the client can never talk the server into issuing.
import { randomBytes } from "node:crypto";
import { getRepositories, type AppRepositories } from "@/server/repositories";
import { listCatalogCourses } from "@/server/services/course-catalog";
import type {
  CertificateRecord,
  NewProjectInput,
  ProjectPatch,
  ProjectRecord,
  ProjectStatus,
  ProjectVisibility,
} from "@/server/repositories/types";

export class ProjectValidationError extends Error {
  readonly field: string;
  constructor(field: string, message: string) {
    super(message);
    this.name = "ProjectValidationError";
    this.field = field;
  }
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const STATUSES: readonly ProjectStatus[] = ["draft", "in_progress", "completed"];
const VISIBILITIES: readonly ProjectVisibility[] = ["private", "public"];

function cleanText(value: unknown, field: string, max: number, required = false): string {
  if (typeof value !== "string") {
    if (required) throw new ProjectValidationError(field, "مقدار متنی معتبر لازم است.");
    return "";
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) throw new ProjectValidationError(field, "این فیلد الزامی است.");
  if (trimmed.length > max) throw new ProjectValidationError(field, `بیش از ${max} نویسه مجاز نیست.`);
  return trimmed;
}

function cleanTechnologies(value: unknown): string[] {
  let list: string[] = [];
  if (Array.isArray(value)) list = value.filter((v): v is string => typeof v === "string");
  else if (typeof value === "string") list = value.split(/[,،]/);
  const cleaned = list.map((v) => v.trim()).filter((v) => v.length > 0);
  if (cleaned.some((v) => v.length > 30)) {
    throw new ProjectValidationError("technologies", "هر فناوری حداکثر ۳۰ نویسه است.");
  }
  return [...new Set(cleaned)].slice(0, 20);
}

function cleanRepoUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new ProjectValidationError("repoUrl", "آدرس نامعتبر است.");
  const trimmed = value.trim();
  if (trimmed.length > 300) throw new ProjectValidationError("repoUrl", "آدرس بیش از حد طولانی است.");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new ProjectValidationError("repoUrl", "آدرس باید یک URL کامل و معتبر باشد.");
  }
  // https-only: a portfolio link must never become an open redirect / script URL.
  if (url.protocol !== "https:" || !url.hostname.includes(".")) {
    throw new ProjectValidationError("repoUrl", "فقط آدرس https معتبر پذیرفته می‌شود.");
  }
  // Userinfo (https://user@host/…) makes the displayed host misleading and is
  // never needed for a public repository/demo link.
  if (url.username || url.password) {
    throw new ProjectValidationError("repoUrl", "آدرس نباید شامل نام کاربری/رمز عبور باشد.");
  }
  return url.toString();
}

function cleanCourseSlug(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !SLUG_RE.test(value)) {
    throw new ProjectValidationError("courseSlug", "شناسهٔ دوره نامعتبر است.");
  }
  return value;
}

function cleanStatus(value: unknown): ProjectStatus | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !(STATUSES as readonly string[]).includes(value)) {
    throw new ProjectValidationError("status", "وضعیت نامعتبر است.");
  }
  return value as ProjectStatus;
}

function cleanVisibility(value: unknown): ProjectVisibility | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !(VISIBILITIES as readonly string[]).includes(value)) {
    throw new ProjectValidationError("visibility", "حالت نمایش نامعتبر است.");
  }
  return value as ProjectVisibility;
}

export interface ProjectServiceDeps {
  repos?: AppRepositories;
  catalog?: () => Promise<Array<{ slug: string; title: string; lessonCount: number }>>;
}

async function resolveCatalog(deps?: ProjectServiceDeps): Promise<Array<{ slug: string; title: string; lessonCount: number }>> {
  if (deps?.catalog) return deps.catalog();
  try {
    const courses = await listCatalogCourses();
    return courses.map((c) => ({ slug: c.slug, title: c.title, lessonCount: c.lessonCount }));
  } catch {
    return [];
  }
}

export function parseNewProject(body: unknown): NewProjectInput {
  const b = (body ?? {}) as Record<string, unknown>;
  return {
    title: cleanText(b.title, "title", 120, true),
    description: cleanText(b.description, "description", 2000),
    technologies: cleanTechnologies(b.technologies),
    status: cleanStatus(b.status) ?? "draft",
    courseSlug: cleanCourseSlug(b.courseSlug),
    repoUrl: cleanRepoUrl(b.repoUrl),
    visibility: cleanVisibility(b.visibility) ?? "private",
  };
}

export function parseProjectPatch(body: unknown): ProjectPatch {
  const b = (body ?? {}) as Record<string, unknown>;
  const patch: ProjectPatch = {};
  if ("title" in b) patch.title = cleanText(b.title, "title", 120, true);
  if ("description" in b) patch.description = cleanText(b.description, "description", 2000);
  if ("technologies" in b) patch.technologies = cleanTechnologies(b.technologies);
  if ("status" in b) patch.status = cleanStatus(b.status);
  if ("courseSlug" in b) patch.courseSlug = cleanCourseSlug(b.courseSlug);
  if ("repoUrl" in b) patch.repoUrl = cleanRepoUrl(b.repoUrl);
  if ("visibility" in b) patch.visibility = cleanVisibility(b.visibility);
  return patch;
}

export async function createProjectForUser(userId: number, body: unknown, deps: ProjectServiceDeps = {}): Promise<ProjectRecord> {
  const input = parseNewProject(body);
  const repos = deps.repos ?? getRepositories();
  if (input.courseSlug) {
    const catalog = await resolveCatalog(deps);
    if (catalog.length > 0 && !catalog.some((c) => c.slug === input.courseSlug)) {
      throw new ProjectValidationError("courseSlug", "چنین دوره‌ای در کاتالوگ نیست.");
    }
  }
  const project = await repos.projects.createProject(userId, input);
  await repos.audit.log(userId, "project.create", { projectId: project.id }).catch(() => undefined);
  return project;
}

export async function updateProjectForUser(
  userId: number,
  projectId: number,
  body: unknown,
  deps: ProjectServiceDeps = {},
): Promise<ProjectRecord> {
  const patch = parseProjectPatch(body);
  const repos = deps.repos ?? getRepositories();
  if (patch.courseSlug) {
    const catalog = await resolveCatalog(deps);
    if (catalog.length > 0 && !catalog.some((c) => c.slug === patch.courseSlug)) {
      throw new ProjectValidationError("courseSlug", "چنین دوره‌ای در کاتالوگ نیست.");
    }
  }
  const updated = await repos.projects.updateProject(userId, projectId, patch);
  await repos.audit.log(userId, "project.update", { projectId }).catch(() => undefined);
  return updated;
}

export async function deleteProjectForUser(userId: number, projectId: number, deps: ProjectServiceDeps = {}): Promise<boolean> {
  const repos = deps.repos ?? getRepositories();
  const deleted = await repos.projects.deleteProject(userId, projectId);
  if (deleted) await repos.audit.log(userId, "project.delete", { projectId }).catch(() => undefined);
  return deleted;
}

export async function addMilestoneForUser(
  userId: number,
  projectId: number,
  body: unknown,
  deps: ProjectServiceDeps = {},
): Promise<Awaited<ReturnType<AppRepositories["projects"]["addMilestone"]>>> {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = cleanText(b.title, "title", 200, true);
  const repos = deps.repos ?? getRepositories();
  return repos.projects.addMilestone(userId, projectId, title);
}

/** Owner view first; otherwise the public portfolio view (if visibility=public). */
export async function getProjectForViewer(
  viewerId: number | null,
  projectId: number,
  deps: ProjectServiceDeps = {},
): Promise<(ProjectRecord & { ownerName?: string; isOwner: boolean }) | null> {
  const repos = deps.repos ?? getRepositories();
  if (viewerId !== null) {
    const own = await repos.projects.getOwnProject(viewerId, projectId).catch(() => null);
    if (own) return { ...own, isOwner: true };
  }
  const pub = await repos.projects.getPublicProject(projectId).catch(() => null);
  return pub ? { ...pub, isOwner: false } : null;
}

/* ------------------------------ certificates ------------------------------ */

export type IssueCertificateResult =
  | { ok: true; certificate: CertificateRecord; alreadyExisted: boolean }
  | { ok: false; reason: "course_not_found" | "course_not_completed" | "no_lessons" };

function certificateCode(courseSlug: string): string {
  const random = randomBytes(6).toString("hex").toUpperCase();
  return `CN-${courseSlug.toUpperCase().replace(/[^A-Z0-9-]/g, "")}-${random}`;
}

/**
 * Issue a certificate only when the learner has completed ALL catalog lessons
 * of the course. Idempotent: re-issuing returns the original certificate.
 * This issues CodeNova's internal platform certificate — never presented as
 * an externally accredited credential.
 */
export async function issueCertificateIfEligible(
  userId: number,
  courseSlug: string,
  deps: ProjectServiceDeps = {},
): Promise<IssueCertificateResult> {
  if (!SLUG_RE.test(courseSlug)) return { ok: false, reason: "course_not_found" };
  const repos = deps.repos ?? getRepositories();
  const existing = await repos.certificates.getByUserAndCourse(userId, courseSlug).catch(() => null);
  if (existing) return { ok: true, certificate: existing, alreadyExisted: true };

  const catalog = await resolveCatalog(deps);
  const course = catalog.find((c) => c.slug === courseSlug);
  if (!course) return { ok: false, reason: "course_not_found" };
  if (course.lessonCount <= 0) return { ok: false, reason: "no_lessons" };

  const snapshot = await repos.progress.getSnapshot(userId);
  const completed = Object.values(snapshot.lessons).filter(
    (l) => l.courseSlug === courseSlug && l.completed,
  ).length;
  if (completed < course.lessonCount) return { ok: false, reason: "course_not_completed" };

  // The repository insert is ON CONFLICT DO NOTHING; the only way it can
  // fail after eligibility is a random code collision with another user's
  // certificate. Retry with fresh codes (bounded) instead of surfacing a 500.
  let certificate: CertificateRecord | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3 && !certificate; attempt += 1) {
    try {
      certificate = await repos.certificates.issueCertificate(userId, courseSlug, certificateCode(courseSlug));
    } catch (err) {
      lastError = err;
      // A concurrent issuance may have won the race meanwhile — prefer it.
      const raced = await repos.certificates.getByUserAndCourse(userId, courseSlug).catch(() => null);
      if (raced) certificate = raced;
    }
  }
  if (!certificate) throw lastError instanceof Error ? lastError : new Error("certificate issuance failed");
  await repos.audit.log(userId, "certificate.issue", { courseSlug, certificateId: certificate.id }).catch(() => undefined);
  return { ok: true, certificate, alreadyExisted: false };
}

export interface CertificateView extends CertificateRecord {
  courseTitle: string;
  valid: boolean;
}

export async function listMyCertificates(userId: number, deps: ProjectServiceDeps = {}): Promise<CertificateView[]> {
  const repos = deps.repos ?? getRepositories();
  const [certificates, catalog] = await Promise.all([
    repos.certificates.listForUser(userId).catch(() => []),
    resolveCatalog(deps),
  ]);
  const titleBySlug = new Map(catalog.map((c) => [c.slug, c.title]));
  return certificates.map((c) => ({
    ...c,
    courseTitle: titleBySlug.get(c.courseSlug) ?? c.courseSlug,
    valid: c.revokedAt === null,
  }));
}

export interface CompletedCourseInfo {
  slug: string;
  title: string;
  lessonCount: number;
  hasCertificate: boolean;
}

/** Courses the learner has fully completed (real progress vs catalog counts). */
export async function listCompletedCourses(userId: number, deps: ProjectServiceDeps = {}): Promise<CompletedCourseInfo[]> {
  const repos = deps.repos ?? getRepositories();
  const [catalog, snapshot, certificates] = await Promise.all([
    resolveCatalog(deps),
    repos.progress.getSnapshot(userId).catch(() => null),
    repos.certificates.listForUser(userId).catch(() => []),
  ]);
  if (!snapshot) return [];
  const completedByCourse = new Map<string, number>();
  for (const lesson of Object.values(snapshot.lessons)) {
    if (lesson.completed) completedByCourse.set(lesson.courseSlug, (completedByCourse.get(lesson.courseSlug) ?? 0) + 1);
  }
  const certified = new Set(certificates.map((c) => c.courseSlug));
  return catalog
    .filter((c) => c.lessonCount > 0 && (completedByCourse.get(c.slug) ?? 0) >= c.lessonCount)
    .map((c) => ({ slug: c.slug, title: c.title, lessonCount: c.lessonCount, hasCertificate: certified.has(c.slug) }));
}

export interface VerifyCertificateResult {
  status: "valid" | "revoked" | "not_found";
  learnerName?: string;
  courseSlug?: string;
  courseTitle?: string;
  issuedAt?: Date;
  code?: string;
}

export async function verifyCertificate(code: string, deps: ProjectServiceDeps = {}): Promise<VerifyCertificateResult> {
  if (typeof code !== "string" || code.length < 8 || code.length > 80 || /[^A-Za-z0-9-]/.test(code)) {
    return { status: "not_found" };
  }
  const repos = deps.repos ?? getRepositories();
  const found = await repos.certificates.verifyByCode(code).catch(() => null);
  if (!found) return { status: "not_found" };
  const catalog = await resolveCatalog(deps);
  const courseTitle = catalog.find((c) => c.slug === found.courseSlug)?.title ?? found.courseSlug;
  return {
    status: found.revokedAt ? "revoked" : "valid",
    learnerName: found.learnerName,
    courseSlug: found.courseSlug,
    courseTitle,
    issuedAt: found.issuedAt,
    code: found.code,
  };
}
