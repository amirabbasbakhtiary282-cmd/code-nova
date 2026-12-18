ALTER TABLE `courses` ADD `order_index` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `lesson_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `duration_minutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `runner_availability` text DEFAULT 'display-only' NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `prerequisite_course_slugs` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `next_course_slug` text;--> statement-breakpoint
ALTER TABLE `courses` ADD `final_project` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `steps` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `hint` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `difficulty` text DEFAULT 'easy' NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `runner_available` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `why_it_matters` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `prerequisites` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `second_code_example` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `mistakes` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `next_lesson_hint` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `stuck_hints` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `related_lesson_slug` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `lessons` ADD `related_course_slug` text;