-- Account lifecycle: nullable disabled_at on users.
--
-- NULL (the default) means the account is enabled, so every existing account
-- keeps its current behaviour untouched. A timestamp marks when an administrator
-- disabled the account; clearing it re-enables access. Login and every server-side
-- account check read this column — the JWT carries no such claim.
--
-- Reversible (no data loss, nothing else depends on the column):
--   ALTER TABLE "users" DROP COLUMN "disabled_at";

ALTER TABLE "users" ADD COLUMN "disabled_at" timestamp with time zone;