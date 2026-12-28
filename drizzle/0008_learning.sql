-- Phase 4 — Learning intelligence tables (learning_profiles,
-- notification_preferences, push_subscriptions). Legacy SQLite parity for
-- drizzle-pg/0006_learning.sql. The search helper normalize_search_text and
-- FTS indexes are PostgreSQL-only; the SQLite driver does not serve search.
CREATE TABLE `learning_profiles` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`self_level` text DEFAULT 'unknown' NOT NULL,
	`placement_level` text,
	`confirmed_level` text DEFAULT 'beginner' NOT NULL,
	`goals` text DEFAULT '[]' NOT NULL,
	`interests` text DEFAULT '[]' NOT NULL,
	`weekly_minutes` integer,
	`active_path` text,
	`skipped_course_slugs` text DEFAULT '[]' NOT NULL,
	`onboarding_state` text DEFAULT 'pending' NOT NULL,
	`onboarding_completed_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`category` text NOT NULL,
	`in_app_enabled` integer DEFAULT true NOT NULL,
	`push_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_preferences_user_category_idx` ON `notification_preferences` (`user_id`,`category`);--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`user_agent` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_endpoint_idx` ON `push_subscriptions` (`endpoint`);--> statement-breakpoint
CREATE INDEX `push_subscriptions_user_idx` ON `push_subscriptions` (`user_id`);