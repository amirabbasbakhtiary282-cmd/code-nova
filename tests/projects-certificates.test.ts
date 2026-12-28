// Phase D — projects/portfolio + certificates against the real PGlite stack.
//
// Verifies: owner-scoping (no IDOR), private-by-default portfolio visibility,
// milestone lifecycle, input validation at the service boundary, and that a
// certificate is issued ONLY after every catalog lesson of a course is really
// completed — then verifies publicly and honours revocation.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getRepositories } from "@/server/repositories";
import { isRepositoryNotFoundError } from "@/server/repositories/errors";
import {
  createProjectForUser,
  issueCertificateIfEligible,
  listCompletedCourses,
  ProjectValidationError,
  verifyCertificate,
} from "@/server/services/projects";

const repos = () => getRepositories();

async function makeUser(label: string): Promise<number> {
  const user = await repos().users.createUser({
    name: label,
    email: `${label}-${randomUUID()}@example.invalid`,
    passwordHash: "x",
  });
  return user.id;
}

async function seededCatalog() {
  const rows = await repos().adminCourses.listPublishedCatalog();
  return rows.map((r) => ({ slug: r.slug, title: r.title, lessonCount: r.lessonCount }));
}

beforeAll(async () => {
  const catalog = await seededCatalog();
  expect(catalog.length).toBeGreaterThan(0);
});

describe("projects repository + service", () => {
  it("creates a private draft by default and scopes every read/write to the owner", async () => {
    const owner = await makeUser("OwnerA");
    const stranger = await makeUser("StrangerB");

    const project = await createProjectForUser(owner, {
      title: "وب‌اپ یادداشت",
      technologies: "React, PostgreSQL",
      repoUrl: "https://github.com/example/notes",
    });

    expect(project.visibility).toBe("private");
    expect(project.status).toBe("draft");
    expect(project.technologies).toEqual(["React", "PostgreSQL"]);

    // Stranger sees nothing and cannot mutate it (no IDOR oracle).
    expect(await repos().projects.getOwnProject(stranger, project.id)).toBeNull();
    await expect(
      repos().projects.updateProject(stranger, project.id, { title: "hacked" }),
    ).rejects.toSatisfy((e: unknown) => isRepositoryNotFoundError(e));
    expect(await repos().projects.deleteProject(stranger, project.id)).toBe(false);
    expect(await repos().projects.getPublicProject(project.id)).toBeNull();

    // Owner flow: milestones lifecycle.
    const m1 = await repos().projects.addMilestone(owner, project.id, "راه‌اندازی دیتابیس");
    const m2 = await repos().projects.addMilestone(owner, project.id, "رابط کاربری");
    expect(m2.sortOrder).toBe(1);
    const done = await repos().projects.setMilestoneDone(owner, m1.id, true);
    expect(done.done).toBe(true);
    await expect(
      repos().projects.setMilestoneDone(stranger, m2.id, true),
    ).rejects.toSatisfy((e: unknown) => isRepositoryNotFoundError(e));

    // Publish to portfolio explicitly.
    const pub = await repos().projects.updateProject(owner, project.id, { visibility: "public" });
    expect(pub.visibility).toBe("public");
    expect(pub.milestones).toHaveLength(2);
    const publicView = await repos().projects.getPublicProject(project.id);
    expect(publicView?.ownerName).toBe("OwnerA");
    expect(publicView).not.toHaveProperty("email");

    expect(await repos().projects.deleteMilestone(owner, m2.id)).toBe(true);
    expect(await repos().projects.deleteProject(owner, project.id)).toBe(true);
  });

  it("rejects unsafe repo URLs and oversized/blank titles at the service boundary", async () => {
    const user = await makeUser("Validator");
    await expect(createProjectForUser(user, { title: "x", repoUrl: "http://github.com/a/b" })).rejects.toThrow(
      ProjectValidationError,
    );
    await expect(createProjectForUser(user, { title: "x", repoUrl: "javascript:alert(1)" })).rejects.toThrow(
      ProjectValidationError,
    );
    await expect(createProjectForUser(user, { title: "  " })).rejects.toThrow(ProjectValidationError);
    await expect(createProjectForUser(user, { title: "t", status: "done" })).rejects.toThrow(
      ProjectValidationError,
    );
    // Misleading userinfo URLs are rejected even over https.
    await expect(
      createProjectForUser(user, { title: "x", repoUrl: "https://github.com@evil.example/a/b" }),
    ).rejects.toThrow(ProjectValidationError);
    await expect(
      createProjectForUser(user, { title: "x", repoUrl: "https://user:pass@github.com/a/b" }),
    ).rejects.toThrow(ProjectValidationError);
  });
});

describe("certificates", () => {
  it("issues only after REAL completion of every lesson, idempotently, and verifies/revokes", async () => {
    const user = await makeUser("LearnerC");
    const catalog = await seededCatalog();
    const course = catalog.find((c) => c.lessonCount > 0)!;
    const deps = { catalog: async () => catalog };

    const lessons = await repos().adminContent.listPublicLessons(course.slug);
    expect(lessons.length).toBe(course.lessonCount);

    // Not completed yet → refused.
    const early = await issueCertificateIfEligible(user, course.slug, deps);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe("course_not_completed");

    // Complete a strict subset → still refused.
    for (const lesson of lessons.slice(0, -1)) {
      await repos().progress.markLessonComplete(user, course.slug, lesson.slug);
    }
    expect((await issueCertificateIfEligible(user, course.slug, deps)).ok).toBe(false);

    // Complete the last lesson → eligible.
    const last = lessons[lessons.length - 1];
    await repos().progress.markLessonComplete(user, course.slug, last.slug);

    const completedCourses = await listCompletedCourses(user, deps);
    expect(completedCourses.some((c) => c.slug === course.slug && !c.hasCertificate)).toBe(true);

    const issued = await issueCertificateIfEligible(user, course.slug, deps);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    expect(issued.alreadyExisted).toBe(false);
    expect(issued.certificate.code).toContain(course.slug.toUpperCase());

    // Idempotent: same code, alreadyExisted=true.
    const again = await issueCertificateIfEligible(user, course.slug, deps);
    expect(again.ok && again.certificate.code === issued.certificate.code && again.alreadyExisted).toBe(true);

    // Public verification.
    const verified = await verifyCertificate(issued.certificate.code, deps);
    expect(verified.status).toBe("valid");
    expect(verified.learnerName).toBe("LearnerC");
    expect(verified.courseTitle).toBe(course.title);
    expect(JSON.stringify(verified)).not.toContain("@example.invalid");

    expect((await verifyCertificate("CN-NOPE-000000", deps)).status).toBe("not_found");
    expect((await verifyCertificate("../../etc/passwd", deps)).status).toBe("not_found");

    // Revocation flips the public status.
    await repos().certificates.revokeCertificate(issued.certificate.id);
    expect((await verifyCertificate(issued.certificate.code, deps)).status).toBe("revoked");
  });

  it("returns course_not_found for unknown slugs", async () => {
    const user = await makeUser("LearnerD");
    const deps = { catalog: async () => (await seededCatalog()) };
    const res = await issueCertificateIfEligible(user, "no-such-course", deps);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("course_not_found");
  });
});

describe("certificate issuance robustness", () => {
  it("retries with a fresh code when the insert loses a uniqueness race", async () => {
    let attempts = 0;
    const record = {
      id: 99,
      userId: 7,
      courseSlug: "js-intro",
      code: "CN-JS-INTRO-RETRIED",
      revokedAt: null,
      issuedAt: new Date(),
    };
    const fakeRepos = {
      certificates: {
        getByUserAndCourse: async () => null,
        issueCertificate: async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("certificate issuance failed");
          return record;
        },
      },
      progress: {
        getSnapshot: async () => ({
          lessons: {
            a: { courseSlug: "js-intro", lessonSlug: "l1", completed: true, status: "completed" as const, updatedAt: new Date().toISOString() },
          },
          exercises: {},
          learningDays: [],
        }),
      },
      audit: { log: async () => undefined },
    };
    const result = await issueCertificateIfEligible(7, "js-intro", {
      // Minimal structural fake of the repositories the service touches.
      repos: fakeRepos as any,
      catalog: async () => [{ slug: "js-intro", title: "JS", lessonCount: 1 }],
    });
    expect(attempts).toBe(2);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.certificate.code).toBe("CN-JS-INTRO-RETRIED");
  });
});
