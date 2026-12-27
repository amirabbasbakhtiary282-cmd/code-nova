-- Phase 3 Learning Engine — additive, data-preserving migration (MySQL/MariaDB).
-- Existing rows are copied forward; no user data is discarded.

-- lesson_progress: lifecycle in_progress → completed
-- MariaDB/MySQL can ALTER columns directly, but we keep the copy-forward pattern
-- to mirror the tested SQLite migration and stay engine-agnostic.
CREATE TABLE `lesson_progress_new` (
  `id` integer NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` integer NOT NULL,
  `lesson_id` integer NOT NULL,
  `course_slug` varchar(120) NOT NULL,
  `lesson_slug` varchar(120) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'completed',
  `completed_at` datetime(3) NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `lesson_progress_new_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `lesson_progress_new_lesson_id_fkey` FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
INSERT INTO `lesson_progress_new` (`id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, `status`, `completed_at`, `updated_at`)
SELECT `id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, 'completed', `completed_at`, `completed_at` FROM `lesson_progress`;
--> statement-breakpoint
DROP TABLE `lesson_progress`;
--> statement-breakpoint
RENAME TABLE `lesson_progress_new` TO `lesson_progress`;
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_progress_user_lesson_key` ON `lesson_progress`(`user_id`, `lesson_id`);
--> statement-breakpoint
CREATE INDEX `lesson_progress_user_id_idx` ON `lesson_progress`(`user_id`);
--> statement-breakpoint

-- quiz_attempts: retries + course finals + answer snapshot + merge idempotency
CREATE TABLE `quiz_attempts_new` (
  `id` integer NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` integer NOT NULL,
  `lesson_id` integer NULL,
  `course_slug` varchar(120) NOT NULL DEFAULT '',
  `lesson_slug` varchar(120) NULL,
  `quiz_type` varchar(20) NOT NULL DEFAULT 'lesson',
  `score` integer NOT NULL,
  `total` integer NOT NULL,
  `answers` text NOT NULL,
  `client_key` varchar(80) NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `quiz_attempts_new_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `quiz_attempts_new_lesson_id_fkey` FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
INSERT INTO `quiz_attempts_new` (`id`, `user_id`, `lesson_id`, `course_slug`, `lesson_slug`, `quiz_type`, `score`, `total`, `answers`, `created_at`)
SELECT qa.`id`, qa.`user_id`, qa.`lesson_id`, COALESCE(c.`slug`, ''), l.`slug`, 'lesson', qa.`score`, qa.`total`, '[]', qa.`created_at`
FROM `quiz_attempts` qa
JOIN `lessons` l ON l.`id` = qa.`lesson_id`
JOIN `courses` c ON c.`id` = l.`course_id`;
--> statement-breakpoint
DROP TABLE `quiz_attempts`;
--> statement-breakpoint
RENAME TABLE `quiz_attempts_new` TO `quiz_attempts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `quiz_attempts_client_key_key` ON `quiz_attempts`(`client_key`);
--> statement-breakpoint
CREATE INDEX `quiz_attempts_user_id_created_at_idx` ON `quiz_attempts`(`user_id`, `created_at`);
--> statement-breakpoint
CREATE INDEX `quiz_attempts_user_id_quiz_type_course_slug_lesson_slug_idx` ON `quiz_attempts`(`user_id`, `quiz_type`, `course_slug`, `lesson_slug`);
--> statement-breakpoint

-- submission_history: append-only exercise check history
CREATE TABLE `submission_history` (
  `id` integer NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` integer NOT NULL,
  `exercise_id` integer NULL,
  `exercise_slug` varchar(190) NOT NULL,
  `code` mediumtext NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'saved',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `submission_history_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `submission_history_exercise_id_fkey` FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `submission_history_user_id_exercise_slug_created_at_idx` ON `submission_history`(`user_id`, `exercise_slug`, `created_at`);
--> statement-breakpoint

-- lesson_notes: one personal note per user per lesson (upsert)
CREATE TABLE `lesson_notes` (
  `id` integer NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` integer NOT NULL,
  `course_slug` varchar(120) NOT NULL,
  `lesson_slug` varchar(120) NOT NULL,
  `body` text NOT NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `lesson_notes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_notes_user_id_course_slug_lesson_slug_key` ON `lesson_notes`(`user_id`, `course_slug`, `lesson_slug`);
--> statement-breakpoint

-- lesson_bookmarks: saved-for-later and favorites
CREATE TABLE `lesson_bookmarks` (
  `id` integer NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` integer NOT NULL,
  `course_slug` varchar(120) NOT NULL,
  `lesson_slug` varchar(120) NOT NULL,
  `kind` varchar(20) NOT NULL DEFAULT 'bookmark',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `lesson_bookmarks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_bookmarks_user_id_course_slug_lesson_slug_kind_key` ON `lesson_bookmarks`(`user_id`, `course_slug`, `lesson_slug`, `kind`);
