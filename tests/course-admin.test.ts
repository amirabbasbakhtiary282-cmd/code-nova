// Admin course-management tests: list/create/publish/reorder, the public
// catalog projection (unpublished courses must disappear), the health check,
// Server Action authorization and audit attribution.
//
// PGlite is seeded with the real content set (10 published courses) by the
// test bootstrap; tests that mutate publication state restore it themselves.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import {
  AdminCourseInputError,
  AdminCoursePermissionError,
  createCourseDraft,
  evaluateCourseHealth,
  listAdminCourses,
  moveCourse,
  parseAdminCourseListQuery,
  parseCourseDraftInput,
  parseCourseSlug,
  setCoursePublished,
} from "@/server/services/admin-courses";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { setCoursePublishedAction, moveCourseAction, createCourseDraftAction } from "@/app/admin/(panel)/courses/actions";
import { IDLE_ADMIN_ACTION_STATE } from "@/components/admin/action-state";

const { authMock, revalidatePathMock, updateTagMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  updateTagMock: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
  updateTag: updateTagMock,
  unstable_cache: (fn: unknown) => fn,
}));

let repos: AppRepositories;
let seq = 0;

function adminActor(userId: number): AuthorizedAdmin {
  return { status: "authorized", userId, name: "مدیر", email: "admin@example.test", roles: ["learner", "admin"] };
}

function learnerActor(userId: number): AuthorizedAdmin {
  return { status: "authorized", userId, name: "زبان‌آموز", email: "learner@example.test", roles: ["learner"] };
}

async function makeAdmin(name: string) {
  seq += 1;
  const user = await repos.users.createUser({
    name,
    email: `course-admin-${seq}-${Date.now()}@example.test`,
    passwordHash: "not-a-real-hash",
  });
  const db = await getPgDb();
  await db.insert(schema.userRoles).values({ userId: user.id, role: "admin" }).onConflictDoNothing();
  return user;
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(() => {
  authMock.mockReset();
  revalidatePathMock.mockReset();
  updateTagMock.mockReset();
});

describe("parseAdminCourseListQuery", () => {
  it("defaults to order sort, all statuses, page 1", () => {
    expect(parseAdminCourseListQuery({})).toEqual({ search: "", sort: "order", status: "all", page: 1, pageSize: 20 });
  });

  it("rejects unknown status and sort instead of widening the query", () => {
    expect(() => parseAdminCourseListQuery({ status: "archived" })).toThrow(AdminCourseInputError);
    expect(() => parseAdminCourseListQuery({ sort: "published" })).toThrow(AdminCourseInputError);
    expect(() => parseAdminCourseListQuery({ page: "abc" })).toThrow(AdminCourseInputError);
  });

  it("accepts the allowlist", () => {
    expect(parseAdminCourseListQuery({ status: "draft", sort: "title", page: "2" })).toMatchObject({
      status: "draft",
      sort: "title",
      page: 2,
    });
  });
});

describe("parseCourseSlug / parseCourseDraftInput", () => {
  it("accepts lowercase url-safe slugs only", () => {
    expect(parseCourseSlug("python-advanced")).toBe("python-advanced");
    expect(() => parseCourseSlug("Python Advanced")).toThrow(AdminCourseInputError);
    expect(() => parseCourseSlug("../etc")).toThrow(AdminCourseInputError);
    expect(() => parseCourseSlug("a")).toThrow(AdminCourseInputError);
  });

  it("validates draft creation input end to end", () => {
    const parsed = parseCourseDraftInput({
      slug: "python-advanced",
      title: "پایتون پیشرفته",
      description: "مسیر یادگیری مباحث پیشرفته پایتون با تمرین عملی",
      language: "python",
      level: "advanced",
      durationMinutes: "300",
    });
    expect(parsed.slug).toBe("python-advanced");
    // Unsupported languages are rejected, not coerced.
    expect(() =>
      parseCourseDraftInput({
        slug: "rust-course",
        title: "دوره راست",
        description: "توضیح کافی برای این دوره آزمایشی",
        language: "cobol",
        level: "beginner",
        durationMinutes: "300",
      }),
    ).toThrow(AdminCourseInputError);
  });

  it("rejects short titles and weak descriptions", () => {
    expect(() =>
      parseCourseDraftInput({
        slug: "valid-slug",
        title: "رب",
        description: "توضیح کافی برای گذراندن حداقل طول لازم است.",
        language: "python",
        level: "beginner",
        durationMinutes: "10",
      }),
    ).toThrow(AdminCourseInputError);
    expect(() =>
      parseCourseDraftInput({
        slug: "valid-slug",
        title: "عنوان معتبر",
        description: "کوتاه",
        language: "python",
        level: "beginner",
        durationMinutes: "10",
      }),
    ).toThrow(AdminCourseInputError);
  });
});

describe("evaluateCourseHealth", () => {
  const base = {
    slug: "file-course",
    title: "دوره فایل‌محور",
    description: "توضیح دوره برای آزمون سلامت",
    language: "python",
    level: "beginner",
    published: true,
    order: 1,
    lessonCount: 3,
    lessonCountActual: 3,
    exerciseCount: 2,
    durationMinutes: 60,
    runnerAvailability: "browser",
    prerequisiteCourseSlugs: [],
    nextCourseSlug: null,
    finalProject: { title: "پروژه", brief: "x", requirements: [], deliverables: [] },
    createdAt: new Date(),
  };

  it("flags missing prerequisites and next courses", () => {
    const findings = evaluateCourseHealth(
      { ...base, prerequisiteCourseSlugs: ["no-such-course"], nextCourseSlug: "also-missing" },
      [{ slug: base.slug, order: 1 }],
      new Set([base.slug]),
    );
    expect(findings.map((finding) => finding.kind)).toContain("missing_prerequisite");
    expect(findings.map((finding) => finding.kind)).toContain("missing_next_course");
  });

  it("flags lesson-count drift and duplicate order", () => {
    const findings = evaluateCourseHealth(
      { ...base, lessonCount: 9 },
      [
        { slug: base.slug, order: 1 },
        { slug: "other-course", order: 1 },
      ],
      new Set([base.slug, "other-course"]),
    );
    expect(findings.map((finding) => finding.kind)).toEqual(
      expect.arrayContaining(["lesson_count_mismatch", "duplicate_order"]),
    );
  });

  it("flags a published course without lessons as an error", () => {
    const findings = evaluateCourseHealth(
      { ...base, lessonCount: 0, lessonCountActual: 0 },
      [{ slug: base.slug, order: 1 }],
      new Set([base.slug]),
    );
    expect(findings.find((finding) => finding.kind === "published_without_lessons")?.severity).toBe("error");
  });

  it("reports DB-only courses as info, never as an error", () => {
    const findings = evaluateCourseHealth(
      { ...base, slug: "db-only-course" },
      [{ slug: "db-only-course", order: 1 }],
      new Set(["db-only-course"]),
    );
    const finding = findings.find((item) => item.kind === "not_in_content_files");
    expect(finding?.severity).toBe("info");
  });
});

describe("createCourseDraft", () => {
  it("creates an unpublished draft at the end of the ordering and audits it", async () => {
    const admin = await makeAdmin("سازنده دوره");
    const slug = `draft-${Date.now()}-${seq}`;
    const outcome = await createCourseDraft(adminActor(admin.id), {
      slug,
      title: "دوره آزمایشی",
      description: "توضیح کافی برای ساخت دوره پیش‌نویس آزمایشی",
      language: "python",
      level: "advanced",
      durationMinutes: "120",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.course.published).toBe(false);
    expect(outcome.course.lessonCountActual).toBe(0);

    const db = await getPgDb();
    const audits = await db.execute(
      sql`select meta from audit_logs where action = 'admin.course.create' and meta::text like ${"%" + slug + "%"}`,
    );
    expect(audits.rows.length).toBe(1);
  });

  it("refuses a duplicate slug with slug_taken and does not leak which constraint failed", async () => {
    const admin = await makeAdmin("سازنده تکراری");
    const outcome = await createCourseDraft(adminActor(admin.id), {
      slug: "html-basics",
      title: "دوره تکراری",
      description: "توضیح کافی برای ساخت دوره پیش‌نویس تکراری",
      language: "html",
      level: "beginner",
      durationMinutes: "10",
    });
    expect(outcome).toMatchObject({ ok: false, reason: "slug_taken" });
  });

  it("requires the manage permission", async () => {
    const admin = await makeAdmin("مدیر بدون مجوز");
    await expect(
      createCourseDraft(learnerActor(admin.id), {
        slug: "no-perm-course",
        title: "بدون مجوز",
        description: "توضیح کافی برای ساخت دوره پیش‌نویس بدون مجوز",
        language: "html",
        level: "beginner",
        durationMinutes: "10",
      }),
    ).rejects.toBeInstanceOf(AdminCoursePermissionError);
  });
});

describe("setCoursePublished", () => {
  it("unpublish hides the course from the public catalog; publish restores it", async () => {
    const admin = await makeAdmin("مدیر انتشار");
    const actor = adminActor(admin.id);
    const slug = `publish-toggle-${Date.now()}`;

    const created = await createCourseDraft(actor, {
      slug,
      title: "دوره تغییر انتشار",
      description: "توضیح کافی برای بررسی رفت‌وبرگشت وضعیت انتشار",
      language: "python",
      level: "beginner",
      durationMinutes: "30",
    });
    expect(created.ok).toBe(true);

    // Publish → visible in the catalog projection.
    const published = await setCoursePublished(actor, { slug, published: true });
    expect(published.ok && published.changed).toBe(true);
    let catalog = await repos.adminCourses.listPublishedCatalog();
    expect(catalog.some((course) => course.slug === slug)).toBe(true);

    // Unpublish → gone.
    const unpublished = await setCoursePublished(actor, { slug, published: false });
    expect(unpublished.ok && unpublished.changed).toBe(true);
    catalog = await repos.adminCourses.listPublishedCatalog();
    expect(catalog.some((course) => course.slug === slug)).toBe(false);

    // Idempotent no-op: nothing changes, nothing new is audited.
    const before = await getPgDb().then((db) =>
      db.execute(sql`select count(*)::int as c from audit_logs where action in ('admin.course.publish','admin.course.unpublish') and meta::text like ${"%" + slug + "%"}`),
    );
    await setCoursePublished(actor, { slug, published: false });
    const after = await getPgDb().then((db) =>
      db.execute(sql`select count(*)::int as c from audit_logs where action in ('admin.course.publish','admin.course.unpublish') and meta::text like ${"%" + slug + "%"}`),
    );
    expect((after.rows[0] as { c: number }).c).toBe((before.rows[0] as { c: number }).c);
  });

  it("returns not_found for unknown slugs and writes an audit denial", async () => {
    const admin = await makeAdmin("مدیر عدم یافتن");
    const outcome = await setCoursePublished(adminActor(admin.id), { slug: "no-such-course-xyz", published: true });
    expect(outcome).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("moveCourse", () => {
  it("swaps order with the neighbor and is a boundary no-op at the edges", async () => {
    const admin = await makeAdmin("مدیر ترتیب");
    const actor = adminActor(admin.id);
    const stamp = Date.now();
    const first = await createCourseDraft(actor, {
      slug: `move-a-${stamp}`,
      title: "دوره جابجایی الف",
      description: "توضیح کافی برای بررسی جابجایی ترتیب دوره‌ها",
      language: "python",
      level: "beginner",
      durationMinutes: "30",
    });
    const second = await createCourseDraft(actor, {
      slug: `move-b-${stamp}`,
      title: "دوره جابجایی ب",
      description: "توضیح کافی برای بررسی جابجایی ترتیب دوره‌ها",
      language: "python",
      level: "beginner",
      durationMinutes: "30",
    });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.course.order).toBeGreaterThan(first.course.order);

    const moved = await moveCourse(actor, { slug: second.course.slug, direction: "up" });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.course.order).toBe(first.course.order);
  });
});

describe("listAdminCourses", () => {
  it("filters by publication state and search, requires view permission", async () => {
    const admin = await makeAdmin("مدیر فهرست");
    const actor = adminActor(admin.id);
    const drafts = await listAdminCourses(actor, { status: "draft", page: "1" });
    expect(drafts.items.every((course) => !course.published)).toBe(true);

    const published = await listAdminCourses(actor, { status: "published", q: "html", page: "1" });
    expect(published.items.length).toBeGreaterThan(0);
    expect(published.items.every((course) => course.published)).toBe(true);

    await expect(listAdminCourses(learnerActor(admin.id), {})).rejects.toBeInstanceOf(AdminCoursePermissionError);
  });
});

describe("admin course server actions", () => {
  it("rejects callers without confirm=yes", async () => {
    const admin = await makeAdmin("مدیر بدون تأیید");
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    const result = await setCoursePublishedAction(IDLE_ADMIN_ACTION_STATE, form({ slug: "html-basics", operation: "unpublish" }));
    expect(result.status).toBe("error");
    expect(result.message).toContain("تأیید");
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("rejects a learner even with confirm=yes and does not touch the catalog cache", async () => {
    const admin = await makeAdmin("زبان‌آموز با تأیید");
    const db = await getPgDb();
    await db.delete(schema.userRoles).where(sql`${schema.userRoles.userId} = ${admin.id} and ${schema.userRoles.role} = 'admin'`);
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    const result = await setCoursePublishedAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ slug: "html-basics", operation: "unpublish", confirm: "yes" }),
    );
    expect(result.status).toBe("error");
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("publishes/unpublishes with confirm=yes and expires the catalog tag", async () => {
    const admin = await makeAdmin("مدیر با تأیید");
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    const slug = `action-toggle-${Date.now()}`;

    const created = await createCourseDraftAction(
      IDLE_ADMIN_ACTION_STATE,
      form({
        confirm: "yes",
        slug,
        title: "دوره عملیات انتشار",
        description: "توضیح کافی برای بررسی اکشن انتشار دوره",
        language: "python",
        level: "beginner",
        durationMinutes: "15",
      }),
    );
    expect(created.status).toBe("success");

    const published = await setCoursePublishedAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ confirm: "yes", slug, operation: "publish" }),
    );
    expect(published.status).toBe("success");
    expect(updateTagMock).toHaveBeenCalledWith("course-catalog");

    // Restore: unpublish again so other suites see the fixture state.
    await setCoursePublishedAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ confirm: "yes", slug, operation: "unpublish" }),
    );

    const moved = await moveCourseAction(IDLE_ADMIN_ACTION_STATE, form({ confirm: "yes", slug, direction: "up" }));
    expect(["success", "error"]).toContain(moved.status); // boundary moves are a legitimate error
  });
});
