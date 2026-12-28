// LEGACY SQLite stub for projects/certificates (Phase D).
// Same rule as blog/content: PostgreSQL (or embedded PGlite) is the single
// tested implementation; the legacy driver stays rollback-only.
import type { AppRepositories } from "./types";
import { RepositoryUnsupportedError } from "./errors";

const unsupported = <A extends unknown[], R>(name: string) => {
  return async (..._args: A): Promise<R> => {
    throw new RepositoryUnsupportedError(
      `Projects/certificates require DB_DRIVER=postgres or pglite (attempted: ${name})`,
    );
  };
};

export function createSqliteProjectRepository(): AppRepositories["projects"] {
  return {
    createProject: unsupported("createProject"),
    updateProject: unsupported("updateProject"),
    deleteProject: unsupported("deleteProject"),
    getOwnProject: unsupported("getOwnProject"),
    listOwnProjects: unsupported("listOwnProjects"),
    getPublicProject: unsupported("getPublicProject"),
    listPublicProjects: unsupported("listPublicProjects"),
    addMilestone: unsupported("addMilestone"),
    setMilestoneDone: unsupported("setMilestoneDone"),
    deleteMilestone: unsupported("deleteMilestone"),
  };
}

export function createSqliteCertificateRepository(): AppRepositories["certificates"] {
  return {
    issueCertificate: unsupported("issueCertificate"),
    getByUserAndCourse: unsupported("getByUserAndCourse"),
    listForUser: unsupported("listForUser"),
    verifyByCode: unsupported("verifyByCode"),
    revokeCertificate: unsupported("revokeCertificate"),
  };
}
