// PostgreSQL implementation of the projects & certificates repositories.
//
// Ownership rules (enforced here, not just in the service):
// - own-project reads/writes always filter by userId; a foreign id looks
//   exactly like a missing one (RepositoryNotFoundError) — never an IDOR.
// - public reads filter visibility='public' and expose the owner's display
//   name only (never email).
// - certificate issuance is idempotent per (user, course) via the unique
//   index + ON CONFLICT DO NOTHING … RETURNING fallback select.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getPgDb } from "@/db/pg";
import * as schema from "@/db/schema.pg";
import { RepositoryNotFoundError } from "./errors";
import type {
  CertificateRecord,
  CertificateRepository,
  ProjectMilestoneRecord,
  ProjectRecord,
  ProjectRepository,
  ProjectStatus,
  ProjectVisibility,
} from "./types";

const MAX_TECHNOLOGIES = 20;
const MAX_LIMIT = 100;

function parseTechnologies(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string").slice(0, MAX_TECHNOLOGIES);
  } catch {
    return [];
  }
}

function toMilestone(row: schema.ProjectMilestoneRow): ProjectMilestoneRecord {
  return { id: row.id, projectId: row.projectId, title: row.title, done: row.done, sortOrder: row.sortOrder };
}

function toProject(row: schema.ProjectRow, milestones: ProjectMilestoneRecord[] = []): ProjectRecord {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    description: row.description,
    technologies: parseTechnologies(row.technologies),
    status: row.status as ProjectStatus,
    courseSlug: row.courseSlug,
    repoUrl: row.repoUrl,
    visibility: row.visibility as ProjectVisibility,
    milestones,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toCertificate(row: schema.CertificateRow): CertificateRecord {
  return {
    id: row.id,
    userId: row.userId,
    courseSlug: row.courseSlug,
    code: row.code,
    revokedAt: row.revokedAt,
    issuedAt: row.createdAt,
  };
}

async function milestonesFor(
  db: Awaited<ReturnType<typeof getPgDb>>,
  projectIds: number[],
): Promise<Map<number, ProjectMilestoneRecord[]>> {
  const map = new Map<number, ProjectMilestoneRecord[]>();
  if (projectIds.length === 0) return map;
  const rows = await db
    .select()
    .from(schema.projectMilestones)
    .where(inArray(schema.projectMilestones.projectId, projectIds))
    .orderBy(asc(schema.projectMilestones.sortOrder), asc(schema.projectMilestones.id));
  for (const row of rows) {
    const arr = map.get(row.projectId) ?? [];
    arr.push(toMilestone(row));
    map.set(row.projectId, arr);
  }
  return map;
}

export function createPgProjectRepository(): ProjectRepository {
  return {
    async createProject(userId, input) {
      const db = await getPgDb();
      const rows = await db
        .insert(schema.projects)
        .values({
          userId,
          title: input.title,
          description: input.description ?? "",
          technologies: JSON.stringify((input.technologies ?? []).slice(0, MAX_TECHNOLOGIES)),
          status: input.status ?? "draft",
          courseSlug: input.courseSlug ?? null,
          repoUrl: input.repoUrl ?? null,
          visibility: input.visibility ?? "private",
        })
        .returning();
      return toProject(rows[0]);
    },

    async updateProject(userId, projectId, patch) {
      const db = await getPgDb();
      const set: Partial<schema.ProjectRow> = { updatedAt: new Date() };
      const applied = { ...patch };
      if (applied.title !== undefined) set.title = applied.title;
      if (applied.description !== undefined) set.description = applied.description;
      if (applied.technologies !== undefined) set.technologies = JSON.stringify(applied.technologies.slice(0, MAX_TECHNOLOGIES));
      if (applied.status !== undefined) set.status = applied.status;
      if (applied.courseSlug !== undefined) set.courseSlug = applied.courseSlug;
      if (applied.repoUrl !== undefined) set.repoUrl = applied.repoUrl;
      if (applied.visibility !== undefined) set.visibility = applied.visibility;
      const rows = await db
        .update(schema.projects)
        .set(set)
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .returning();
      if (!rows[0]) throw new RepositoryNotFoundError("project");
      const milestones = await milestonesFor(db, [projectId]);
      return toProject(rows[0], milestones.get(projectId) ?? []);
    },

    async deleteProject(userId, projectId) {
      const db = await getPgDb();
      const rows = await db
        .delete(schema.projects)
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .returning({ id: schema.projects.id });
      return rows.length > 0;
    },

    async getOwnProject(userId, projectId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.projects)
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .limit(1);
      if (!rows[0]) return null;
      const milestones = await milestonesFor(db, [projectId]);
      return toProject(rows[0], milestones.get(projectId) ?? []);
    },

    async listOwnProjects(userId, limit = 50) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.userId, userId))
        .orderBy(desc(schema.projects.updatedAt))
        .limit(Math.min(Math.max(limit, 1), MAX_LIMIT));
      const milestones = await milestonesFor(db, rows.map((r) => r.id));
      return rows.map((r) => toProject(r, milestones.get(r.id) ?? []));
    },

    async getPublicProject(projectId) {
      const db = await getPgDb();
      const rows = await db
        .select({ project: schema.projects, ownerName: schema.users.name })
        .from(schema.projects)
        .innerJoin(schema.users, eq(schema.users.id, schema.projects.userId))
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.visibility, "public")))
        .limit(1);
      if (!rows[0]) return null;
      const milestones = await milestonesFor(db, [projectId]);
      return { ...toProject(rows[0].project, milestones.get(projectId) ?? []), ownerName: rows[0].ownerName };
    },

    async listPublicProjects(limit = 50) {
      const db = await getPgDb();
      const rows = await db
        .select({ project: schema.projects, ownerName: schema.users.name })
        .from(schema.projects)
        .innerJoin(schema.users, eq(schema.users.id, schema.projects.userId))
        .where(eq(schema.projects.visibility, "public"))
        .orderBy(desc(schema.projects.updatedAt))
        .limit(Math.min(Math.max(limit, 1), MAX_LIMIT));
      const milestones = await milestonesFor(db, rows.map((r) => r.project.id));
      return rows.map((r) => ({ ...toProject(r.project, milestones.get(r.project.id) ?? []), ownerName: r.ownerName }));
    },

    async addMilestone(userId, projectId, title) {
      const db = await getPgDb();
      const owned = await db
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .limit(1);
      if (!owned[0]) throw new RepositoryNotFoundError("project");
      const existing = await db
        .select({ id: schema.projectMilestones.id })
        .from(schema.projectMilestones)
        .where(eq(schema.projectMilestones.projectId, projectId));
      const rows = await db
        .insert(schema.projectMilestones)
        .values({ projectId, title, sortOrder: existing.length })
        .returning();
      await db.update(schema.projects).set({ updatedAt: new Date() }).where(eq(schema.projects.id, projectId));
      return toMilestone(rows[0]);
    },

    async setMilestoneDone(userId, milestoneId, done) {
      const db = await getPgDb();
      const rows = await db
        .select({ milestone: schema.projectMilestones })
        .from(schema.projectMilestones)
        .innerJoin(schema.projects, eq(schema.projects.id, schema.projectMilestones.projectId))
        .where(and(eq(schema.projectMilestones.id, milestoneId), eq(schema.projects.userId, userId)))
        .limit(1);
      if (!rows[0]) throw new RepositoryNotFoundError("milestone");
      const updated = await db
        .update(schema.projectMilestones)
        .set({ done })
        .where(eq(schema.projectMilestones.id, milestoneId))
        .returning();
      return toMilestone(updated[0]);
    },

    async deleteMilestone(userId, milestoneId) {
      const db = await getPgDb();
      const owned = await db
        .select({ id: schema.projectMilestones.id })
        .from(schema.projectMilestones)
        .innerJoin(schema.projects, eq(schema.projects.id, schema.projectMilestones.projectId))
        .where(and(eq(schema.projectMilestones.id, milestoneId), eq(schema.projects.userId, userId)))
        .limit(1);
      if (!owned[0]) return false;
      const rows = await db
        .delete(schema.projectMilestones)
        .where(eq(schema.projectMilestones.id, milestoneId))
        .returning({ id: schema.projectMilestones.id });
      return rows.length > 0;
    },
  };
}

export function createPgCertificateRepository(): CertificateRepository {
  const getByUserAndCourse = async (userId: number, courseSlug: string): Promise<CertificateRecord | null> => {
    const db = await getPgDb();
    const rows = await db
      .select()
      .from(schema.certificates)
      .where(and(eq(schema.certificates.userId, userId), eq(schema.certificates.courseSlug, courseSlug)))
      .limit(1);
    return rows[0] ? toCertificate(rows[0]) : null;
  };

  return {
    async issueCertificate(userId, courseSlug, code) {
      const db = await getPgDb();
      const inserted = await db
        .insert(schema.certificates)
        .values({ userId, courseSlug, code })
        .onConflictDoNothing()
        .returning();
      if (inserted[0]) return toCertificate(inserted[0]);
      const existing = await getByUserAndCourse(userId, courseSlug);
      if (!existing) throw new Error("certificate issuance failed");
      return existing;
    },

    getByUserAndCourse,

    async listForUser(userId) {
      const db = await getPgDb();
      const rows = await db
        .select()
        .from(schema.certificates)
        .where(eq(schema.certificates.userId, userId))
        .orderBy(desc(schema.certificates.createdAt));
      return rows.map(toCertificate);
    },

    async verifyByCode(code) {
      const db = await getPgDb();
      const rows = await db
        .select({ cert: schema.certificates, learnerName: schema.users.name })
        .from(schema.certificates)
        .innerJoin(schema.users, eq(schema.users.id, schema.certificates.userId))
        .where(eq(schema.certificates.code, code))
        .limit(1);
      if (!rows[0]) return null;
      return { ...toCertificate(rows[0].cert), learnerName: rows[0].learnerName };
    },

    async revokeCertificate(id) {
      const db = await getPgDb();
      const rows = await db
        .update(schema.certificates)
        .set({ revokedAt: new Date() })
        .where(eq(schema.certificates.id, id))
        .returning({ id: schema.certificates.id });
      return rows.length > 0;
    },
  };
}

