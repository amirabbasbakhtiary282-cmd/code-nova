-- Add structured course/lesson/exercise metadata without dropping rows or changing stable slugs.
-- JSON payloads are backfilled before becoming NOT NULL so existing content remains readable.

ALTER TABLE `courses`
  ADD COLUMN `order_index` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `lesson_count` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `duration_minutes` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `runner_availability` VARCHAR(20) NOT NULL DEFAULT 'display-only',
  ADD COLUMN `prerequisite_course_slugs` TEXT NULL,
  ADD COLUMN `next_course_slug` VARCHAR(120) NULL,
  ADD COLUMN `final_project` TEXT NULL;

UPDATE `courses`
SET `prerequisite_course_slugs` = COALESCE(`prerequisite_course_slugs`, '[]'),
    `final_project` = COALESCE(`final_project`, '{}');

ALTER TABLE `courses`
  MODIFY COLUMN `prerequisite_course_slugs` TEXT NOT NULL,
  MODIFY COLUMN `final_project` TEXT NOT NULL;

ALTER TABLE `lessons`
  ADD COLUMN `why_it_matters` TEXT NULL,
  ADD COLUMN `prerequisites` TEXT NULL,
  ADD COLUMN `second_code_example` TEXT NULL,
  ADD COLUMN `mistakes` TEXT NULL,
  ADD COLUMN `next_lesson_hint` TEXT NULL,
  ADD COLUMN `stuck_hints` TEXT NULL,
  ADD COLUMN `related_lesson_slug` VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN `related_course_slug` VARCHAR(120) NULL;

UPDATE `lessons`
SET `why_it_matters` = COALESCE(`why_it_matters`, ''),
    `prerequisites` = COALESCE(`prerequisites`, ''),
    `second_code_example` = COALESCE(`second_code_example`, '{}'),
    `mistakes` = COALESCE(`mistakes`, '[]'),
    `next_lesson_hint` = COALESCE(`next_lesson_hint`, ''),
    `stuck_hints` = COALESCE(`stuck_hints`, '[]');

ALTER TABLE `lessons`
  MODIFY COLUMN `why_it_matters` TEXT NOT NULL,
  MODIFY COLUMN `prerequisites` TEXT NOT NULL,
  MODIFY COLUMN `second_code_example` TEXT NOT NULL,
  MODIFY COLUMN `mistakes` TEXT NOT NULL,
  MODIFY COLUMN `next_lesson_hint` TEXT NOT NULL,
  MODIFY COLUMN `stuck_hints` TEXT NOT NULL;

ALTER TABLE `exercises`
  ADD COLUMN `steps` TEXT NULL,
  ADD COLUMN `hint` TEXT NULL,
  ADD COLUMN `difficulty` VARCHAR(20) NOT NULL DEFAULT 'easy',
  ADD COLUMN `runner_available` BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE `exercises`
SET `steps` = COALESCE(`steps`, '[]');

ALTER TABLE `exercises`
  MODIFY COLUMN `steps` TEXT NOT NULL;
