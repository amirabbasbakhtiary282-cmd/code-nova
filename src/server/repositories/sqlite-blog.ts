// LEGACY SQLite stub for the Nova Blog & social repository.
//
// The SQLite driver is kept for emergency rollback/import only; the
// production-shaped admin modules (content studio, courses) already throw
// RepositoryUnsupportedError there. Blog follows the same rule: use
// DB_DRIVER=postgres or pglite. This keeps one primary, tested
// implementation (PostgreSQL) instead of two drifting ones.
import type { AppRepositories } from "./types";
import { RepositoryUnsupportedError } from "./errors";

const unsupported = <A extends unknown[], R>(name: string) => {
  return async (..._args: A): Promise<R> => {
    throw new RepositoryUnsupportedError(
      `Nova Blog requires DB_DRIVER=postgres or pglite (attempted: ${name})`,
    );
  };
};

export function createSqliteBlogRepository(): AppRepositories["blog"] {
  return {
    getProfileByUserId: unsupported("getProfileByUserId"),
    getProfileByUsername: unsupported("getProfileByUsername"),
    upsertOwnProfile: unsupported("upsertOwnProfile"),
    countFollowers: unsupported("countFollowers"),
    countFollowing: unsupported("countFollowing"),
    createDraft: unsupported("createDraft"),
    updateOwnPost: unsupported("updateOwnPost"),
    getPostBySlug: unsupported("getPostBySlug"),
    getPostById: unsupported("getPostById"),
    listFeed: unsupported("listFeed"),
    listAuthorPosts: unsupported("listAuthorPosts"),
    listOwnPosts: unsupported("listOwnPosts"),
    submitForReview: unsupported("submitForReview"),
    staffTransition: unsupported("staffTransition"),
    listReviewQueue: unsupported("listReviewQueue"),
    listAllPosts: unsupported("listAllPosts"),
    getAdminStats: unsupported("getAdminStats"),
    toggleLike: unsupported("toggleLike"),
    isLikedBy: unsupported("isLikedBy"),
    toggleFollow: unsupported("toggleFollow"),
    isFollowing: unsupported("isFollowing"),
    listComments: unsupported("listComments"),
    addComment: unsupported("addComment"),
    createReport: unsupported("createReport"),
    listOpenReports: unsupported("listOpenReports"),
    resolveReport: unsupported("resolveReport"),
    listNotifications: unsupported("listNotifications"),
    unreadNotificationCount: unsupported("unreadNotificationCount"),
    markNotificationsRead: unsupported("markNotificationsRead"),
  };
}
