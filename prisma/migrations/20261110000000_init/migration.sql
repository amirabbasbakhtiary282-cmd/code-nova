-- Initial MySQL/MariaDB baseline matching the pre-content-metadata Prisma schema.
-- The following migration adds learner-path metadata without deleting user data.

CREATE TABLE `users` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `users_email_key` (`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_roles` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `role` VARCHAR(30) NOT NULL DEFAULT 'learner',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `user_roles_user_id_role_key` (`user_id`, `role`),
  INDEX `user_roles_user_id_idx` (`user_id`),
  CONSTRAINT `user_roles_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `courses` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(120) NOT NULL,
  `title` VARCHAR(190) NOT NULL,
  `description` TEXT NOT NULL,
  `language` VARCHAR(40) NOT NULL,
  `level` VARCHAR(30) NOT NULL,
  `published` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `courses_slug_key` (`slug`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `lessons` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `course_id` INTEGER NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `title` VARCHAR(190) NOT NULL,
  `order_index` INTEGER NOT NULL,
  `duration_minutes` INTEGER NOT NULL,
  `content` TEXT NOT NULL,
  `code_example` TEXT NOT NULL,
  `key_points` TEXT NOT NULL,
  `exercise` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `lessons_course_id_slug_key` (`course_id`, `slug`),
  INDEX `lessons_course_id_idx` (`course_id`),
  CONSTRAINT `lessons_course_id_fkey`
    FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `exercises` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `course_id` INTEGER NOT NULL,
  `lesson_id` INTEGER NULL,
  `slug` VARCHAR(190) NOT NULL,
  `title` VARCHAR(190) NOT NULL,
  `description` TEXT NOT NULL,
  `language` VARCHAR(40) NOT NULL,
  `level` VARCHAR(30) NOT NULL,
  `starter_code` TEXT NOT NULL,
  `expected_hint` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `exercises_slug_key` (`slug`),
  INDEX `exercises_course_id_idx` (`course_id`),
  INDEX `exercises_lesson_id_idx` (`lesson_id`),
  CONSTRAINT `exercises_course_id_fkey`
    FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `exercises_lesson_id_fkey`
    FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `enrollments` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `course_id` INTEGER NOT NULL,
  `enrolled_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `enrollments_user_id_course_id_key` (`user_id`, `course_id`),
  INDEX `enrollments_user_id_idx` (`user_id`),
  CONSTRAINT `enrollments_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `enrollments_course_id_fkey`
    FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `lesson_progress` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `lesson_id` INTEGER NOT NULL,
  `course_slug` VARCHAR(120) NOT NULL,
  `lesson_slug` VARCHAR(120) NOT NULL,
  `completed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `lesson_progress_user_id_lesson_id_key` (`user_id`, `lesson_id`),
  INDEX `lesson_progress_user_id_idx` (`user_id`),
  CONSTRAINT `lesson_progress_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `lesson_progress_lesson_id_fkey`
    FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `submissions` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `exercise_id` INTEGER NOT NULL,
  `exercise_slug` VARCHAR(190) NOT NULL,
  `code` MEDIUMTEXT NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'pass',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `submissions_user_id_exercise_id_key` (`user_id`, `exercise_id`),
  INDEX `submissions_user_id_idx` (`user_id`),
  CONSTRAINT `submissions_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `submissions_exercise_id_fkey`
    FOREIGN KEY (`exercise_id`) REFERENCES `exercises` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `quiz_attempts` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `lesson_id` INTEGER NOT NULL,
  `score` INTEGER NOT NULL,
  `total` INTEGER NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `quiz_attempts_user_id_lesson_id_key` (`user_id`, `lesson_id`),
  INDEX `quiz_attempts_user_id_idx` (`user_id`),
  CONSTRAINT `quiz_attempts_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `quiz_attempts_lesson_id_fkey`
    FOREIGN KEY (`lesson_id`) REFERENCES `lessons` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NULL,
  `action` VARCHAR(120) NOT NULL,
  `meta` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `audit_logs_user_id_idx` (`user_id`),
  INDEX `audit_logs_action_idx` (`action`),
  CONSTRAINT `audit_logs_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
