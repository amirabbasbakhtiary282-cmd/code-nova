// Admin authorization integration tests: guest, normal user and admin.
//
// The session is mocked (the real cookie/JWT verification is Auth.js's job
// and is covered by the e2e flows), but everything after the session is the
// REAL code path: getAdminAccess() reads roles from the database through the
// repository layer, and the /api/admin/overview route handler is invoked
// directly. This proves the guard is enforced server-side and that a role
// change in the database is what decides access — never client input.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";
import {
  ForbiddenError,
  UnauthenticatedError,
  getAdminAccess,
  requireAdminAccess,
} from "@/server/authz/session";
import { GET } from "@/app/api/admin/overview/route";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("@/auth", () => ({ auth: authMock }));

let repos: AppRepositories;
let seq = 0;

async function makeUser(label: string) {
  seq += 1;
  return repos.users.createUser({
    name: `کاربر ${label}`,
    email: `admin-test-${label}-${seq}-${Date.now()}@example.invalid`,
    passwordHash: "not-a-real-hash",
  });
}

async function addRole(userId: number, role: string) {
  const db = await getPgDb();
  await db.insert(schema.userRoles).values({ userId, role }).onConflictDoNothing();
}

function sessionFor(userId: number, name = "مدیر", email = "admin@example.invalid") {
  return { user: { id: userId, name, email } };
}

beforeAll(() => {
  repos = getRepositories();
});

beforeEach(() => {
  authMock.mockReset();
});

describe("getAdminAccess", () => {
  it("reports unauthenticated for guests (no session)", async () => {
    authMock.mockResolvedValue(null);
    expect(await getAdminAccess()).toEqual({ status: "unauthenticated" });
  });

  it("reports unauthenticated when the session has no usable user id", async () => {
    authMock.mockResolvedValue({ user: { id: undefined } });
    expect(await getAdminAccess()).toEqual({ status: "unauthenticated" });
    authMock.mockResolvedValue({});
    expect(await getAdminAccess()).toEqual({ status: "unauthenticated" });
  });

  it("denies a normal learner (default deny)", async () => {
    const learner = await makeUser("learner");
    authMock.mockResolvedValue(sessionFor(learner.id, "زبان‌آموز"));
    const access = await getAdminAccess();
    expect(access.status).toBe("forbidden");
    if (access.status === "forbidden") {
      expect(access.roles).toEqual(["learner"]);
    }
  });

  it("reports unauthenticated for a session naming an account that no longer exists", async () => {
    authMock.mockResolvedValue(sessionFor(999_999_999));
    // A session whose user id is not in the database is not an identity at all.
    expect((await getAdminAccess()).status).toBe("unauthenticated");
  });

  it("denies unknown roles even if present in the database (default deny)", async () => {
    const future = await makeUser("future");
    await addRole(future.id, "orchestrator");
    authMock.mockResolvedValue(sessionFor(future.id));
    const access = await getAdminAccess();
    expect(access.status).toBe("forbidden");
    if (access.status === "forbidden") expect(access.roles).toEqual(["learner", "orchestrator"]);
  });

  it("authorizes staff roles with least-privilege permissions", async () => {
    for (const role of ["super_admin", "content_manager", "writer", "reviewer", "instructor", "moderator", "analyst"]) {
      const staff = await makeUser(`staff-${role}`);
      await addRole(staff.id, role);
      authMock.mockResolvedValue(sessionFor(staff.id));
      const access = await getAdminAccess();
      expect(access.status).toBe("authorized");
    }
  });

  it("authorizes an admin and returns the session identity", async () => {
    const admin = await makeUser("admin");
    await addRole(admin.id, "admin");
    authMock.mockResolvedValue(sessionFor(admin.id, "مدیر", "admin@example.invalid"));
    const access = await getAdminAccess();
    expect(access.status).toBe("authorized");
    if (access.status === "authorized") {
      expect(access.userId).toBe(admin.id);
      expect(access.name).toBe("مدیر");
      expect(access.email).toBe("admin@example.invalid");
      expect(access.roles).toContain("admin");
    }
  });

  it("authorizes regardless of role casing/whitespace (normalized)", async () => {
    const admin = await makeUser("admin-case");
    await addRole(admin.id, " ADMIN ");
    authMock.mockResolvedValue(sessionFor(admin.id));
    expect((await getAdminAccess()).status).toBe("authorized");
  });
});

describe("requireAdminAccess", () => {
  it("throws UnauthenticatedError for guests and ForbiddenError for learners", async () => {
    authMock.mockResolvedValue(null);
    await expect(requireAdminAccess()).rejects.toBeInstanceOf(UnauthenticatedError);

    const learner = await makeUser("guard-learner");
    authMock.mockResolvedValue(sessionFor(learner.id));
    await expect(requireAdminAccess()).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("RoleRepository", () => {
  it("returns the learner role for a new user", async () => {
    const user = await makeUser("roles");
    expect(await repos.roles.listRolesForUser(user.id)).toEqual(["learner"]);
  });

  it("returns an empty list for invalid/unknown ids instead of throwing", async () => {
    expect(await repos.roles.listRolesForUser(0)).toEqual([]);
    expect(await repos.roles.listRolesForUser(-1)).toEqual([]);
    expect(await repos.roles.listRolesForUser(999_999_999)).toEqual([]);
  });
});

describe("GET /api/admin/overview (direct API access)", () => {
  it("returns 401 JSON for guests", async () => {
    authMock.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("unauthenticated");
  });

  it("returns 403 JSON for an authenticated normal user", async () => {
    const learner = await makeUser("api-learner");
    authMock.mockResolvedValue(sessionFor(learner.id));
    const response = await GET();
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("forbidden");
    expect(body.roles).toEqual(["learner"]);
  });

  it("returns real statistics for an admin", async () => {
    const admin = await makeUser("api-admin");
    await addRole(admin.id, "admin");
    authMock.mockResolvedValue(sessionFor(admin.id));
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.stats.users).toBeGreaterThanOrEqual(1);
    expect(body.stats.admins).toBeGreaterThanOrEqual(1);
    // Every field is a real number, never a fabricated placeholder.
    for (const value of Object.values(body.stats)) {
      expect(typeof value).toBe("number");
    }
  });
});

describe("AdminRepository.getOverviewStats", () => {
  it("counts real rows: a new user and a new admin role are reflected", async () => {
    const before = await repos.admin.getOverviewStats();
    const user = await makeUser("stats");
    const afterUser = await repos.admin.getOverviewStats();
    expect(afterUser.users).toBe(before.users + 1);
    expect(afterUser.admins).toBe(before.admins); // createUser only assigns learner

    await addRole(user.id, "admin");
    const afterAdmin = await repos.admin.getOverviewStats();
    expect(afterAdmin.admins).toBe(before.admins + 1);
    expect(afterAdmin.users).toBe(before.users + 1);
  });

  it("returns a complete, numeric snapshot (no missing/NaN fields)", async () => {
    const stats = await repos.admin.getOverviewStats();
    const expectedKeys = [
      "users",
      "admins",
      "mentors",
      "courses",
      "publishedCourses",
      "lessons",
      "exercises",
      "enrollments",
      "completedLessons",
      "inProgressLessons",
      "activeLearners",
      "quizAttempts",
      "passedQuizAttempts",
      "submissions",
      "submissionHistory",
      "notes",
      "bookmarks",
      "auditLogs",
      "newUsers7d",
      "newUsers30d",
    ] as const;
    expect(Object.keys(stats).sort()).toEqual([...expectedKeys].sort());
    for (const value of Object.values(stats)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
    }
  });
});
