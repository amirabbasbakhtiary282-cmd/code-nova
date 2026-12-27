-- quiz_attempts.client_key: global uniqueness → per-user uniqueness.
-- Mirror of drizzle-pg/0001_quiz_attempts_client_key_per_user.sql for the
-- legacy SQLite driver. 0002 and earlier are intentionally left untouched:
-- this is an additive change so databases that already migrated pick it up.
DROP INDEX `quiz_attempts_client_key_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `quiz_attempts_user_client_key_idx` ON `quiz_attempts` (`user_id`,`client_key`);
