// LEGACY SQLite stub for the Phase 4 learning-intelligence repositories.
// Same rule as the blog module: the SQLite driver is rollback/import-only;
// Phase 4 modules require DB_DRIVER=postgres or pglite.
import type { AppRepositories } from "./types";
import { RepositoryUnsupportedError } from "./errors";

const unsupported = <A extends unknown[], R>(name: string) => {
  return async (..._args: A): Promise<R> => {
    throw new RepositoryUnsupportedError(
      `Learning intelligence requires DB_DRIVER=postgres or pglite (attempted: ${name})`,
    );
  };
};

export function createSqliteLearningRepository(): AppRepositories["learning"] {
  return {
    getLearningProfile: unsupported("getLearningProfile"),
    upsertLearningProfile: unsupported("upsertLearningProfile"),
    setSkippedCourses: unsupported("setSkippedCourses"),
    skipOnboarding: unsupported("skipOnboarding"),
    setActivePath: unsupported("setActivePath"),
    deleteLearningProfile: unsupported("deleteLearningProfile"),
    getCompletedLessonsByCourse: unsupported("getCompletedLessonsByCourse"),
    listNotificationPreferences: unsupported("listNotificationPreferences"),
    setNotificationPreference: unsupported("setNotificationPreference"),
    upsertPushSubscription: unsupported("upsertPushSubscription"),
    removePushSubscription: unsupported("removePushSubscription"),
    listPushSubscriptions: unsupported("listPushSubscriptions"),
  };
}

export function createSqliteSearchRepository(): AppRepositories["search"] {
  return {
    searchGroup: unsupported("searchGroup"),
  };
}
