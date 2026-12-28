-- Site settings: key/value configuration that the application actually reads.
-- Mirrors drizzle-pg/0004_site_settings.sql with SQLite types.
CREATE TABLE `site_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_by` integer REFERENCES `users`(`id`) ON DELETE SET NULL,
	`updated_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_settings_key_idx` ON `site_settings` (`key`);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);
