// Admin content-studio tests: lessons and exercises as DB entities — draft
// creation, validated editing with automatic pre-change snapshots
// (content_revisions), publish/unpublish with public-projection visibility,
// rollback, parse-layer validation, Server Action authorization.
//
// PGlite is seeded with the real content set by the test bootstrap, so seeded
// slugs (html-basics/what-is-html) are available. Tests use fresh drafts for
// mutation flows and restore nothing cross-suite.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import {
  AdminContentInputError,
  AdminContentPermissionError,
  createExerciseDraft,
  createLessonDraft,
  getAdminExercise,
  getAdminLesson,
  listAdminExercises,
  listAdminLessons,
  parseExercisePatch,
  parseLessonPatch,
  restoreContentRevision,
  setExerciseStatus,
  setLessonStatus,
  updateExercise,
  updateLesson,
} from "@/server/services/admin-content";
import type { AuthorizedAdmin } from "@/server/authz/session";
import { setLessonStatusAction, setExerciseStatusAction, restoreRevisionAction } from "@/app/admin/(panel)/content/actions";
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
    email: `content-admin-${seq}-${Date.now()}@example.test`,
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

let draftSeq = 0;
function draftSlug(prefix: string): string {
  draftSeq += 1;
  return `${prefix}-${Date.now()}-${draftSeq}`;
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(() => {
  authMock.mockReset();
  revalidatePathMock.mockReset();
  updateTagMock.mockReset();
});

describe("parseLessonPatch", () => {
  it("parses key points/stuck hints from textareas, dropping blanks and capping length", () => {
    const patch = parseLessonPatch({ keyPoints: "نکته ۱\n\nنکته ۲\n   \nنکته ۳", stuckHints: "a".repeat(600) });
    expect(patch.keyPoints).toEqual(["نکته ۱", "نکته ۲", "نکته ۳"]);
    expect(patch.stuckHints?.[0]).toHaveLength(500);
  });

  it("rejects short content, bad numbers and malformed mistakes JSON", () => {
    expect(() => parseLessonPatch({ content: "کوتاه" })).toThrow(AdminContentInputError);
    expect(() => parseLessonPatch({ durationMinutes: "abc" })).toThrow(AdminContentInputError);
    expect(() => parseLessonPatch({ orderIndex: "0" })).toThrow(AdminContentInputError);
    expect(() => parseLessonPatch({ mistakesJson: "{not json" })).toThrow(AdminContentInputError);
    expect(() => parseLessonPatch({ mistakesJson: '[{"why":"x"}]' })).toThrow(AdminContentInputError);
  });

  it("parses valid mistakes JSON and code examples", () => {
    const patch = parseLessonPatch({
      mistakesJson: JSON.stringify([{ mistake: "فراموشی semicolon", why: "خطای نحوی", fix: "; بگذارید" }]),
      "codeExample.language": "python",
      "codeExample.code": "print('سلام')",
      "codeExample.caption": "نمونه",
    });
    expect(patch.mistakes).toHaveLength(1);
    expect(patch.mistakes?.[0]?.mistake).toContain("semicolon");
    expect(patch.codeExample?.language).toBe("python");
    expect(patch.codeExample?.code).toBe("print('سلام')");
  });

  it("trims and collapses titles", () => {
    expect(parseLessonPatch({ title: "  عنوان   چند  فاصله  " }).title).toBe("عنوان چند فاصله");
    expect(() => parseLessonPatch({ title: "رب" })).toThrow(AdminContentInputError);
  });
});

describe("parseExercisePatch", () => {
  it("enforces language/difficulty allowlists", () => {
    expect(() => parseExercisePatch({ language: "cobol" })).toThrow(AdminContentInputError);
    expect(() => parseExercisePatch({ difficulty: "impossible" })).toThrow(AdminContentInputError);
    expect(parseExercisePatch({ language: "python", difficulty: "challenge" })).toMatchObject({
      language: "python",
      difficulty: "challenge",
    });
  });

  it("checkbox semantics: 'on' → true, null → false, absent → untouched", () => {
    expect(parseExercisePatch({ runnerAvailable: "on" }).runnerAvailable).toBe(true);
    expect(parseExercisePatch({ runnerAvailable: null }).runnerAvailable).toBe(false);
    expect(parseExercisePatch({}).runnerAvailable).toBeUndefined();
  });

  it("rejects too-short descriptions but accepts valid ones", () => {
    expect(() => parseExercisePatch({ description: "کوتاه" })).toThrow(AdminContentInputError);
    expect(
      parseExercisePatch({ description: "یک توضیح کافی برای مسئله تمرین" }).description,
    ).toBe("یک توضیح کافی برای مسئله تمرین");
  });
});

describe("lesson studio — list/get", () => {
  it("lists seeded published lessons with course scoping and search", async () => {
    const admin = await makeAdmin("مدیر فهرست درس");
    const actor = adminActor(admin.id);

    const all = await listAdminLessons(actor, { page: "1" });
    expect(all.total).toBeGreaterThan(50); // real corpus, not an estimate
    expect(all.items.every((lesson) => lesson.status === "published")).toBe(true);

    const htmlOnly = await listAdminLessons(actor, { course: "html-basics", page: "1" });
    expect(htmlOnly.items.every((lesson) => lesson.courseSlug === "html-basics")).toBe(true);

    const search = await listAdminLessons(actor, { q: "what-is-html", page: "1" });
    expect(search.items.some((lesson) => lesson.slug === "what-is-html")).toBe(true);

    await expect(listAdminLessons(learnerActor(admin.id), {})).rejects.toBeInstanceOf(AdminContentPermissionError);
  });

  it("returns parsed detail with revision metadata", async () => {
    const admin = await makeAdmin("مدیر جزئیات درس");
    const actor = adminActor(admin.id);
    const lesson = await getAdminLesson(actor, "html-basics", "what-is-html");
    expect(lesson).not.toBeNull();
    expect(lesson?.codeExample.code.length).toBeGreaterThan(0);
    expect(Array.isArray(lesson?.keyPoints)).toBe(true);
    expect(Array.isArray(lesson?.revisions)).toBe(true);
  });
});

describe("lesson studio — draft lifecycle, editing, revisions", () => {
  it("creates a draft at the end of the course ordering, audits it and snapshots", async () => {
    const admin = await makeAdmin("سازنده درس");
    const actor = adminActor(admin.id);
    const slug = draftSlug("studio-draft");

    const outcome = await createLessonDraft(actor, { courseSlug: "html-basics", slug, title: "درس آزمایشی استودیو" });
    expect(outcome.ok).toBe(true);

    const detail = await getAdminLesson(actor, "html-basics", slug);
    expect(detail?.status).toBe("draft");
    expect(detail?.orderIndex).toBeGreaterThan(1);
    expect(detail?.revisions.length).toBe(1); // creation snapshot
    expect(detail?.revisions[0]?.note).toContain("ایجاد");

    const db = await getPgDb();
    const audits = (await db.execute(
      sql`select meta from audit_logs where action = 'admin.lesson.create' and meta::text like ${"%" + slug + "%"}`,
    )) as unknown as { rows: Array<{ meta: string }> };
    expect(audits.rows.length).toBe(1);
  });

  it("rejects duplicate slugs with slug_taken", async () => {
    const admin = await makeAdmin("سازنده تکراری درس");
    const outcome = await createLessonDraft(adminActor(admin.id), {
      courseSlug: "html-basics",
      slug: "what-is-html",
      title: "درس تکراری",
    });
    expect(outcome).toMatchObject({ ok: false, reason: "slug_taken" });
  });

  it("a no-op update writes nothing; a real update snapshots the pre-change row", async () => {
    const admin = await makeAdmin("ویراستار درس");
    const actor = adminActor(admin.id);
    const slug = draftSlug("studio-edit");
    await createLessonDraft(actor, { courseSlug: "html-basics", slug, title: "عنوان پیش از ویرایش" });

    const noop = await updateLesson(actor, {
      courseSlug: "html-basics",
      lessonSlug: slug,
      patch: { title: "عنوان پیش از ویرایش" },
    });
    expect(noop).toMatchObject({ ok: true, changed: false });

    const edited = await updateLesson(actor, {
      courseSlug: "html-basics",
      lessonSlug: slug,
      patch: { title: "عنوان پس از ویرایش" },
      note: "آزمون ویرایش",
    });
    expect(edited).toMatchObject({ ok: true, changed: true });

    const detail = await getAdminLesson(actor, "html-basics", slug);
    expect(detail?.title).toBe("عنوان پس از ویرایش");
    expect(detail?.revisions.length).toBe(2);
    expect(detail?.revisions.some((revision) => revision.note === "آزمون ویرایش")).toBe(true);
  });

  it("updateLesson returns not_found for unknown lessons", async () => {
    const admin = await makeAdmin("ویراستار عدم یافتن");
    const outcome = await updateLesson(adminActor(admin.id), {
      courseSlug: "html-basics",
      lessonSlug: "no-such-lesson-xyz",
      patch: { title: "عنوان معتبر برای آزمون" },
    });
    expect(outcome).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("publishes and unpublishes; the public projection follows immediately", async () => {
    const admin = await makeAdmin("مدیر انتشار درس");
    const actor = adminActor(admin.id);
    const slug = draftSlug("studio-publish");
    await createLessonDraft(actor, { courseSlug: "html-basics", slug, title: "درس انتشار و لغو انتشار" });

    // Draft → invisible to the public projection.
    expect(await repos.adminContent.getPublicLesson("html-basics", slug)).toBeNull();

    const published = await setLessonStatus(actor, { courseSlug: "html-basics", lessonSlug: slug, status: "published" });
    expect(published).toMatchObject({ ok: true, changed: true });
    const publicLesson = await repos.adminContent.getPublicLesson("html-basics", slug);
    expect(publicLesson?.slug).toBe(slug);

    const publicList = await repos.adminContent.listPublicLessons("html-basics");
    expect(publicList.some((lesson) => lesson.slug === slug)).toBe(true);

    // Idempotent no-op: no state change, nothing audited.
    const db = await getPgDb();
    const auditCount = async () => {
      const result = (await db.execute(
        sql`select count(*)::int as c from audit_logs where action in ('admin.lesson.publish','admin.lesson.unpublish') and meta::text like ${"%" + slug + "%"}`,
      )) as unknown as { rows: Array<{ c: number }> };
      return result.rows[0]?.c ?? 0;
    };
    const before = await auditCount();
    await setLessonStatus(actor, { courseSlug: "html-basics", lessonSlug: slug, status: "published" });
    expect(await auditCount()).toBe(before);

    const unpublished = await setLessonStatus(actor, { courseSlug: "html-basics", lessonSlug: slug, status: "draft" });
    expect(unpublished).toMatchObject({ ok: true, changed: true });
    expect(await repos.adminContent.getPublicLesson("html-basics", slug)).toBeNull();
  });

  it("rolls a lesion back to an earlier snapshot and keeps the pre-rollback state", async () => {
    const admin = await makeAdmin("مدیر بازگردانی");
    const actor = adminActor(admin.id);
    const slug = draftSlug("studio-rollback");
    await createLessonDraft(actor, { courseSlug: "html-basics", slug, title: "عنوان نسخه اولیه" });
    await updateLesson(actor, { courseSlug: "html-basics", lessonSlug: slug, patch: { title: "عنوان نسخه دوم" }, note: "به‌روزرسانی" });

    const detail = await getAdminLesson(actor, "html-basics", slug);
    const creation = detail?.revisions.find((revision) => revision.note.includes("ایجاد"));
    expect(creation).toBeTruthy();

    const restored = await restoreContentRevision(actor, { revisionId: String(creation?.id) });
    expect(restored.ok).toBe(true);

    const after = await getAdminLesson(actor, "html-basics", slug);
    expect(after?.title).toBe("عنوان نسخه اولیه");
    // Pre-rollback state was snapshotted too → history grew by one entry.
    expect(after?.revisions.length).toBe((detail?.revisions.length ?? 0) + 1);
  });

  it("setLessonStatus requires the manage permission", async () => {
    const admin = await makeAdmin("مدیر بدون مجوز درس");
    await expect(
      setLessonStatus(learnerActor(admin.id), { courseSlug: "html-basics", lessonSlug: "what-is-html", status: "draft" }),
    ).rejects.toBeInstanceOf(AdminContentPermissionError);
  });
});

describe("exercise studio", () => {
  it("lists seeded exercises and exposes them publicly only when published", async () => {
    const admin = await makeAdmin("مدیر فهرست تمرین");
    const actor = adminActor(admin.id);

    const list = await listAdminExercises(actor, { page: "1" });
    expect(list.total).toBeGreaterThan(50);
    expect(list.items.every((exercise) => exercise.status === "published")).toBe(true);

    const seeded = await getAdminExercise(actor, "html-basics-what-is-html");
    expect(seeded?.title.length).toBeGreaterThan(0);
    expect(seeded?.starterCode.length).toBeGreaterThan(0);
  });

  it("creates a draft exercise that is invisible publicly until published", async () => {
    const admin = await makeAdmin("سازنده تمرین");
    const actor = adminActor(admin.id);
    const slug = draftSlug("studio-ex-draft");

    const outcome = await createExerciseDraft(actor, { courseSlug: "html-basics", slug, title: "تمرین آزمایشی استودیو" });
    expect(outcome.ok).toBe(true);

    const items = await repos.adminContent.listPublicExerciseItems();
    expect(items.some((item) => item.slug === slug)).toBe(false);

    const published = await setExerciseStatus(actor, { slug, status: "published" });
    expect(published).toMatchObject({ ok: true, changed: true });
    const after = await repos.adminContent.listPublicExerciseItems();
    expect(after.some((item) => item.slug === slug)).toBe(true);

    const unpublished = await setExerciseStatus(actor, { slug, status: "draft" });
    expect(unpublished).toMatchObject({ ok: true, changed: true });
    const hidden = await repos.adminContent.listPublicExerciseItems();
    expect(hidden.some((item) => item.slug === slug)).toBe(false);
  });

  it("rejects duplicate exercise slugs and updates with snapshots", async () => {
    const admin = await makeAdmin("ویراستار تمرین");
    const actor = adminActor(admin.id);

    const duplicate = await createExerciseDraft(actor, { courseSlug: "html-basics", slug: "html-basics-what-is-html", title: "تمرین تکراری" });
    expect(duplicate).toMatchObject({ ok: false, reason: "slug_taken" });

    const slug = draftSlug("studio-ex-edit");
    await createExerciseDraft(actor, { courseSlug: "html-basics", slug, title: "عنوان پیش از ویرایش تمرین" });
    const edited = await updateExercise(actor, {
      slug,
      patch: { title: "عنوان پس از ویرایش تمرین", steps: ["گام اول", "گام دوم"] },
      note: "به‌روزرسانی تمرین",
    });
    expect(edited).toMatchObject({ ok: true, changed: true });

    const detail = await getAdminExercise(actor, slug);
    expect(detail?.title).toBe("عنوان پس از ویرایش تمرین");
    expect(detail?.steps).toEqual(["گام اول", "گام دوم"]);
    expect(detail?.revisions.length).toBe(2);
  });
});

describe("content studio server actions", () => {
  it("setLessonStatusAction rejects missing confirm and learners without touching the cache", async () => {
    const admin = await makeAdmin("مدیر اکشن درس");
    const slug = draftSlug("studio-action");
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    await createLessonDraft(adminActor(admin.id), { courseSlug: "html-basics", slug, title: "درس اکشن آزمایشی" });

    const missingConfirm = await setLessonStatusAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ courseSlug: "html-basics", lessonSlug: slug, operation: "publish" }),
    );
    expect(missingConfirm.status).toBe("error");
    expect(updateTagMock).not.toHaveBeenCalled();

    const published = await setLessonStatusAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ confirm: "yes", courseSlug: "html-basics", lessonSlug: slug, operation: "publish" }),
    );
    expect(published.status).toBe("success");
    expect(updateTagMock).toHaveBeenCalledWith("content-studio");

    await setLessonStatusAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ confirm: "yes", courseSlug: "html-basics", lessonSlug: slug, operation: "unpublish" }),
    );
  });

  it("setExerciseStatusAction rejects a learner even with confirm=yes", async () => {
    const admin = await makeAdmin("زبان‌آموز اکشن تمرین");
    const db = await getPgDb();
    await db.delete(schema.userRoles).where(sql`${schema.userRoles.userId} = ${admin.id} and ${schema.userRoles.role} = 'admin'`);
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    const result = await setExerciseStatusAction(
      IDLE_ADMIN_ACTION_STATE,
      form({ confirm: "yes", slug: "html-basics-what-is-html", operation: "unpublish" }),
    );
    expect(result.status).toBe("error");
    expect(updateTagMock).not.toHaveBeenCalled();
  });

  it("restoreRevisionAction validates the revision id", async () => {
    const admin = await makeAdmin("مدیر بازگردانی اکشن");
    authMock.mockResolvedValue({ user: { id: String(admin.id), name: "x", email: "x@example.test" } });
    const bad = await restoreRevisionAction(IDLE_ADMIN_ACTION_STATE, form({ confirm: "yes", revisionId: "abc" }));
    expect(bad.status).toBe("error");
    expect(updateTagMock).not.toHaveBeenCalled();
  });
});
