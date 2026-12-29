// Canonical data model — Drizzle ORM, SQLite dialect (live dev/preview DB).
// The production MySQL path is defined in prisma/schema.prisma with the SAME
// logical models; both are accessed through the repository interfaces in
// src/server/repositories/types.ts so UI code never depends on the driver.
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  // Mirror of schema.pg.ts: optional normalized login username (identifier
  // only, never a role grant). must_change_password below is a legacy column
  // from the removed forced-password-change feature — kept for DB
  // compatibility, no longer read or written by application code.
  username: text("username").unique(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  // NULL = enabled; a timestamp marks the moment an admin disabled the account.
  disabledAt: integer("disabled_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const userRoles = sqliteTable(
  "user_roles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("learner"), // 'learner' | 'mentor' | 'admin'
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("user_roles_user_role_idx").on(t.userId, t.role)],
);

export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  language: text("language").notNull(),
  level: text("level").notNull(),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  orderIndex: integer("order_index").notNull().default(0),
  lessonCount: integer("lesson_count").notNull().default(0),
  durationMinutes: integer("duration_minutes").notNull().default(0),
  runnerAvailability: text("runner_availability").notNull().default("display-only"),
  prerequisiteCourseSlugs: text("prerequisite_course_slugs").notNull().default("[]"), // JSON: string[]
  nextCourseSlug: text("next_course_slug"),
  finalProject: text("final_project").notNull().default("{}"), // JSON: FinalProject
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const lessons = sqliteTable(
  "lessons",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    orderIndex: integer("order_index").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    content: text("content").notNull(),
    codeExample: text("code_example").notNull(), // JSON: {language, code, outputPreview?}
    keyPoints: text("key_points").notNull(), // JSON: string[]
    exercise: text("exercise").notNull(), // JSON: LessonExercise[]
    whyItMatters: text("why_it_matters").notNull().default(""),
    prerequisites: text("prerequisites").notNull().default(""),
    secondCodeExample: text("second_code_example").notNull().default("{}"), // JSON: LessonCodeExample
    mistakes: text("mistakes").notNull().default("[]"), // JSON: CommonMistake[]
    nextLessonHint: text("next_lesson_hint").notNull().default(""),
    stuckHints: text("stuck_hints").notNull().default("[]"), // JSON: string[]
    relatedLessonSlug: text("related_lesson_slug").notNull().default(""),
    relatedCourseSlug: text("related_course_slug"),
    // Publication state owned by the admin panel; seeded rows stay 'published'.
    status: text("status").notNull().default("published"),
  },
  (t) => [uniqueIndex("lessons_course_slug_idx").on(t.courseId, t.slug)],
);

export const exercises = sqliteTable(
  "exercises",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    language: text("language").notNull(),
    level: text("level").notNull(),
    starterCode: text("starter_code").notNull(),
    expectedHint: text("expected_hint").notNull(),
    steps: text("steps").notNull().default("[]"), // JSON: ordered exercise guidance
    hint: text("hint"),
    difficulty: text("difficulty").notNull().default("easy"),
    runnerAvailable: integer("runner_available", { mode: "boolean" }).notNull().default(false),
    // Publication state owned by the admin panel; seeded rows stay 'published'.
    status: text("status").notNull().default("published"),
  },
  (t) => [uniqueIndex("exercises_slug_idx").on(t.slug)],
);

export const enrollments = sqliteTable(
  "enrollments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    enrolledAt: integer("enrolled_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("enrollments_user_course_idx").on(t.userId, t.courseId)],
);

export const lessonProgress = sqliteTable(
  "lesson_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    courseSlug: text("course_slug").notNull(), // denormalized for stable, readable queries
    lessonSlug: text("lesson_slug").notNull(),
    // Lifecycle: 'in_progress' (lesson opened, not finished) → 'completed'.
    status: text("status").notNull().default("completed"), // 'in_progress' | 'completed'
    completedAt: integer("completed_at", { mode: "timestamp_ms" }), // NULL while in_progress
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("lesson_progress_user_lesson_idx").on(t.userId, t.lessonId)],
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    exerciseSlug: text("exercise_slug").notNull(),
    code: text("code").notNull().default(""), // JSON of editor buffers at solve time
    status: text("status").notNull().default("pass"), // 'pass' | 'fail' | 'saved'
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("submissions_user_exercise_idx").on(t.userId, t.exerciseId)],
);

export const quizAttempts = sqliteTable(
  "quiz_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Nullable: course-final quizzes have no single lesson. SetNull keeps
    // attempt history readable if the lesson content is ever rebuilt.
    lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    courseSlug: text("course_slug").notNull().default(""),
    lessonSlug: text("lesson_slug"),
    quizType: text("quiz_type").notNull().default("lesson"), // 'lesson' | 'course'
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    // JSON: QuizAnswerResult[] snapshot (selected options, per-question correctness, explanations)
    answers: text("answers").notNull().default("[]"),
    // Idempotency key for guest→account snapshot merges (client-generated).
    clientKey: text("client_key"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    // Per-user uniqueness, mirroring drizzle-pg 0001: the key is
    // client-generated, so a global index lets one learner's key block (and
    // leak) another's attempt.
    uniqueIndex("quiz_attempts_user_client_key_idx").on(t.userId, t.clientKey),
    index("quiz_attempts_user_created_idx").on(t.userId, t.createdAt),
    index("quiz_attempts_user_quiz_idx").on(t.userId, t.quizType, t.courseSlug, t.lessonSlug),
  ],
);

// Append-only audit of every exercise check (pass or fail). `submissions`
// stays the one-row-per-user-per-exercise "solved" projection; this table is
// the full history the learner can review.
export const submissionHistory = sqliteTable(
  "submission_history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id").references(() => exercises.id, { onDelete: "set null" }),
    exerciseSlug: text("exercise_slug").notNull(),
    code: text("code").notNull().default(""),
    status: text("status").notNull().default("saved"), // 'pass' | 'fail' | 'saved'
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("submission_history_user_exercise_idx").on(t.userId, t.exerciseSlug, t.createdAt)],
);

export const lessonNotes = sqliteTable(
  "lesson_notes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseSlug: text("course_slug").notNull(),
    lessonSlug: text("lesson_slug").notNull(),
    body: text("body").notNull().default(""),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("lesson_notes_user_lesson_idx").on(t.userId, t.courseSlug, t.lessonSlug)],
);

export const lessonBookmarks = sqliteTable(
  "lesson_bookmarks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseSlug: text("course_slug").notNull(),
    lessonSlug: text("lesson_slug").notNull(),
    kind: text("kind").notNull().default("bookmark"), // 'bookmark' | 'favorite'
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("lesson_bookmarks_user_lesson_kind_idx").on(t.userId, t.courseSlug, t.lessonSlug, t.kind)],
);

export const contentRevisions = sqliteTable(
  "content_revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 'lesson' | 'exercise' — the entity the snapshot belongs to.
    entityType: text("entity_type").notNull(),
    // '<courseSlug>/<lessonSlug>' for lessons, '<exerciseSlug>' for exercises.
    entityKey: text("entity_key").notNull(),
    // Full pre-change row serialized as JSON (columns exactly as stored).
    snapshot: text("snapshot").notNull(),
    note: text("note").notNull().default(""),
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("content_revisions_entity_idx").on(t.entityType, t.entityKey, t.createdAt)],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    meta: text("meta"), // JSON
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("audit_logs_created_at_idx").on(t.createdAt)],
);

export type UserRow = typeof users.$inferSelect;
export type CourseRow = typeof courses.$inferSelect;
export type LessonRow = typeof lessons.$inferSelect;
export type ExerciseRow = typeof exercises.$inferSelect;
export type ContentRevisionRow = typeof contentRevisions.$inferSelect;
export type LessonProgressRow = typeof lessonProgress.$inferSelect;
export type SubmissionRow = typeof submissions.$inferSelect;
export type QuizAttemptRow = typeof quizAttempts.$inferSelect;
export type SubmissionHistoryRow = typeof submissionHistory.$inferSelect;
export type LessonNoteRow = typeof lessonNotes.$inferSelect;
export type LessonBookmarkRow = typeof lessonBookmarks.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;

export const siteSettings = sqliteTable(
  "site_settings",
  {
    id: text("id").primaryKey(), // crypto.randomUUID() assigned by the repository
    key: text("key").notNull(),
    value: text("value").notNull(),
    updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("site_settings_key_idx").on(t.key)],
);

export type SiteSettingRow = typeof siteSettings.$inferSelect;

export const blogProfiles = sqliteTable(
  "blog_profiles",
  {
    id: text("id").primaryKey(), // crypto.randomUUID() assigned by the repository
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    bio: text("bio").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    uniqueIndex("blog_profiles_username_idx").on(t.username),
    uniqueIndex("blog_profiles_user_idx").on(t.userId),
  ],
);

export const blogFollows = sqliteTable(
  "blog_follows",
  {
    id: text("id").primaryKey(),
    followerId: integer("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followedId: integer("followed_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    uniqueIndex("blog_follows_pair_idx").on(t.followerId, t.followedId),
    index("blog_follows_followed_idx").on(t.followedId),
  ],
);

export const blogPosts = sqliteTable(
  "blog_posts",
  {
    id: text("id").primaryKey(),
    authorId: integer("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    bodyMarkdown: text("body_markdown").notNull(),
    status: text("status").notNull().default("draft"),
    likeCount: integer("like_count").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    uniqueIndex("blog_posts_slug_idx").on(t.slug),
    index("blog_posts_status_published_idx").on(t.status, t.publishedAt),
    index("blog_posts_author_idx").on(t.authorId, t.createdAt),
  ],
);

export const blogPostLikes = sqliteTable(
  "blog_post_likes",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("blog_post_likes_pair_idx").on(t.postId, t.userId)],
);

export const blogComments = sqliteTable(
  "blog_comments",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => blogComments.id, {
      onDelete: "set null",
    }), // null = top-level
    body: text("body").notNull(),
    status: text("status").notNull().default("visible"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("blog_comments_post_idx").on(t.postId, t.createdAt)],
);

export const blogReports = sqliteTable(
  "blog_reports",
  {
    id: text("id").primaryKey(),
    reporterId: integer("reporter_id").references(() => users.id, { onDelete: "set null" }),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason").notNull(),
    details: text("details").notNull().default(""),
    isAppeal: integer("is_appeal", { mode: "boolean" }).notNull().default(false),
    status: text("status").notNull().default("open"),
    resolvedBy: integer("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("blog_reports_status_idx").on(t.status, t.createdAt)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    kind: text("kind").notNull(),
    actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    title: text("title").notNull(),
    href: text("href"),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_user_unread_idx").on(t.userId, t.readAt),
  ],
);


export const learningProfiles = sqliteTable("learning_profiles", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  selfLevel: text("self_level").notNull().default("unknown"),
  placementLevel: text("placement_level"),
  confirmedLevel: text("confirmed_level").notNull().default("beginner"),
  goals: text("goals").notNull().default("[]"),
  interests: text("interests").notNull().default("[]"),
  weeklyMinutes: integer("weekly_minutes"),
  activePath: text("active_path"),
  skippedCourseSlugs: text("skipped_course_slugs").notNull().default("[]"),
  onboardingState: text("onboarding_state").notNull().default("pending"),
  onboardingCompletedAt: integer("onboarding_completed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const notificationPreferences = sqliteTable(
  "notification_preferences",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    inAppEnabled: integer("in_app_enabled", { mode: "boolean" }).notNull().default(true),
    pushEnabled: integer("push_enabled", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("notification_preferences_user_category_idx").on(t.userId, t.category)],
);

export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_idx").on(t.endpoint),
    index("push_subscriptions_user_idx").on(t.userId),
  ],
);

export type BlogProfileRow = typeof blogProfiles.$inferSelect;
export type BlogFollowRow = typeof blogFollows.$inferSelect;
export type BlogPostRow = typeof blogPosts.$inferSelect;
export type BlogPostLikeRow = typeof blogPostLikes.$inferSelect;
export type BlogCommentRow = typeof blogComments.$inferSelect;
export type BlogReportRow = typeof blogReports.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type LearningProfileRow = typeof learningProfiles.$inferSelect;
export type NotificationPreferenceRow = typeof notificationPreferences.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
