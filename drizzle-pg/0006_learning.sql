-- Phase 4 — Learning intelligence (learning_profiles, notification_preferences,
-- push_subscriptions) + PostgreSQL FTS support for global search.
-- Additive only; safe to apply on a live database inside a transaction.
-- The blog_comments.parent_id self-FK aligns the DB with src/db/schema.pg.ts
-- (the column has existed since 0005_blog.sql without the constraint).
CREATE TABLE "learning_profiles" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"self_level" text DEFAULT 'unknown' NOT NULL,
	"placement_level" text,
	"confirmed_level" text DEFAULT 'beginner' NOT NULL,
	"goals" text DEFAULT '[]' NOT NULL,
	"interests" text DEFAULT '[]' NOT NULL,
	"weekly_minutes" integer,
	"active_path" text,
	"skipped_course_slugs" text DEFAULT '[]' NOT NULL,
	"onboarding_state" text DEFAULT 'pending' NOT NULL,
	"onboarding_completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"category" text NOT NULL,
	"in_app_enabled" boolean DEFAULT true NOT NULL,
	"push_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "learning_profiles" ADD CONSTRAINT "learning_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_preferences_user_category_idx" ON "notification_preferences" USING btree ("user_id","category");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_idx" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_parent_id_blog_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blog_comments"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
-- Persian/Arabic-aware text normalization for FTS. IMMUTABLE so it can be used
-- in index expressions. Handles: Arabic-script diacritics/tatwil, Arabic Yeh/Kaf
-- -> Persian forms, Arabic-Alef forms -> plain Alef, Persian/Arabic-Indic digits
-- -> ASCII digits, ZWNJ -> space, zero-width/bidi marks removed, Latin lowercased.
-- Mirror of normalizeSearchText() in src/server/services/search.ts — keep in sync.
CREATE OR REPLACE FUNCTION "normalize_search_text"(input text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $fn$
  SELECT trim(
    regexp_replace(
      regexp_replace(
        lower(
          translate(
            regexp_replace(
              regexp_replace(coalesce(input, ''), U&'\200C', ' ', 'g'),
              U&'[\064B-\065F\0670\0610-\061A\06D6-\06ED\0640]', '', 'g'
            ),
            U&'\064A\0649\0643\0622\0623\0625\06F0\06F1\06F2\06F3\06F4\06F5\06F6\06F7\06F8\06F9\0660\0661\0662\0663\0664\0665\0666\0667\0668\0669',
            U&'\06CC\06CC\06A9\0627\0627\0627\0030\0031\0032\0033\0034\0035\0036\0037\0038\0039\0030\0031\0032\0033\0034\0035\0036\0037\0038\0039'
          )
        ),
        U&'[\200B-\200F\202A-\202E\2066-\2069\FEFF]', '', 'g'
      ),
      '\s+', ' ', 'g'
    )
  )
$fn$;
--> statement-breakpoint
CREATE INDEX "courses_search_idx" ON "courses" USING gin (to_tsvector('simple', normalize_search_text(title || ' ' || description)));--> statement-breakpoint
CREATE INDEX "lessons_search_idx" ON "lessons" USING gin (to_tsvector('simple', normalize_search_text(title || ' ' || content)));--> statement-breakpoint
CREATE INDEX "blog_posts_search_idx" ON "blog_posts" USING gin (to_tsvector('simple', normalize_search_text(title || ' ' || excerpt || ' ' || body_markdown))) WHERE "status" = 'published';--> statement-breakpoint
CREATE INDEX "blog_profiles_search_idx" ON "blog_profiles" USING gin (to_tsvector('simple', normalize_search_text(username || ' ' || display_name)));
