-- Phase 3 Learning Engine — additive, data-preserving migration.
-- Existing rows are copied forward; no user data is discarded.

-- lesson_progress: lifecycle in_progress → completed (completed_at nullable)
CREATE TABLE `lesson_progress_new` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
  `lesson_id` integer NOT NULL REFERENCES `lessons`(`id`) ON DELETE cascade,
  `course_slug` text NOT NULL,
  `lesson_slug` text NOT NULL,
  `status` text NOT NULL DEFAULT 'completed',
  `completed_at` integer,
  `updated_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
INSERT INTO `lesson_progress_new` (`id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, `status`, `completed_at`, `updated_at`)
SELECT `id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, 'completed', `completed_at`, `completed_at` FROM `lesson_progress`;
--> statement-breakpoint
DROP TABLE `lesson_progress`;
--> statement-breakpoint
ALTER TABLE `lesson_progress_new` RENAME TO `lesson_progress`;
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_progress_user_lesson_idx` ON `lesson_progress` (`user_id`, `lesson_id`);
--> statement-breakpoint

-- quiz_attempts: retries + course finals + answer snapshot + merge idempotency
CREATE TABLE `quiz_attempts_new` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
  `lesson_id` integer REFERENCES `lessons`(`id`) ON DELETE set null,
  `course_slug` text NOT NULL DEFAULT '',
  `lesson_slug` text,
  `quiz_type` text NOT NULL DEFAULT 'lesson',
  `score` integer NOT NULL,
  `total` integer NOT NULL,
  `answers` text NOT NULL DEFAULT '[]',
  `client_key` text,
  `created_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
INSERT INTO `quiz_attempts_new` (`id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, `quiz_type`, `score`, `total`, `answers`, `created_at`)
SELECT qa.`id`, qa.`user_id`, qa.`lesson_id`, COALESCE(c.`slug`, ''), l.`slug`, 'lesson', qa.`score`, qa.`total`, '[]', qa.`created_at`
FROM `quiz_attempts` qa
JOIN `lessons` l ON l.`id` = qa.`lesson_id`
JOIN `courses` c ON c.`id` = l.`course_id`;
--> statement-breakpoint
DROP TABLE `quiz_attempts`;
--> statement-breakpoint
ALTER TABLE `quiz_attempts_new` RENAME TO `quiz_attempts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `quiz_attempts_client_key_idx` ON `quiz_attempts` (`client_key`);
--> statement-breakpoint
CREATE INDEX `quiz_attempts_user_created_idx` ON `quiz_attempts` (`user_id`, `created_at`);
--> statement-breakpoint
CREATE INDEX `quiz_attempts_user_quiz_idx` ON `quiz_attempts` (`user_id`, `quiz_type`, `course_slug`, `lesson_slug`);
--> statement-breakpoint

-- submission_history: append-only record of every exercise check (pass/fail/saved)
CREATE TABLE `submission_history` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
  `exercise_id` integer REFERENCES `exercises`(`id`) ON DELETE set null,
  `exercise_slug` text NOT NULL,
  `code` text NOT NULL DEFAULT '',
  `status` text NOT NULL DEFAULT 'saved',
  `created_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE INDEX `submission_history_user_exercise_idx` ON `submission_history` (`user_id`, `exercise_slug`, `created_at`);
--> statement-breakpoint

-- lesson_notes: one personal note per user per lesson (upsert)
CREATE TABLE `lesson_notes` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
  `course_slug` text NOT NULL,
  `lesson_slug` text NOT NULL,
  `body` text NOT NULL DEFAULT '',
  `updated_at` integer NOT NULL DEFAULT (unixepoch() * 1000),
  `created_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_notes_user_lesson_idx` ON `lesson_notes` (`user_id`, `course_slug`, `lesson_slug`);
--> statement-breakpoint

-- lesson_bookmarks: saved-for-later and favorites (one row per kind per lesson)
CREATE TABLE `lesson_bookmarks` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
  `course_slug` text NOT NULL,
  `lesson_slug` text NOT NULL,
  `kind` text NOT NULL DEFAULT 'bookmark',
  `created_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_bookmarks_user_lesson_kind_idx` ON `lesson_bookmarks` (`user_id`, `course_slug`, `lesson_slug`, `kind`);
