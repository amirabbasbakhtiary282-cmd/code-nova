-- quiz_attempts.client_key: global uniqueness → per-user uniqueness.
--
-- The guest→account merge key is client-generated, so a global unique index
-- lets one learner's key block another learner's attempt (and leaks that the
-- key exists). Scope it to the owning user instead.
--
-- 0000_init.sql is intentionally left untouched: this is an additive change so
-- databases that already ran 0000 pick it up cleanly.
DROP INDEX "quiz_attempts_client_key_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_attempts_user_client_key_idx" ON "quiz_attempts" USING btree ("user_id","client_key");