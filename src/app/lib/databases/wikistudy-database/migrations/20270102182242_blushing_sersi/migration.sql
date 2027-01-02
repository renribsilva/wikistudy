CREATE TABLE "schedule_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"schedule_id" uuid NOT NULL,
	"unit_id" text,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"locked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "schedule_sessions_kind_check" CHECK ("kind" IN ('study', 'review', 'custom')),
	CONSTRAINT "schedule_sessions_status_check" CHECK ("status" IN ('planned', 'done', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "schedules" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL CONSTRAINT "schedules_user_id_unique" UNIQUE,
	"content_version" text NOT NULL,
	"language" text NOT NULL,
	"time_zone" text NOT NULL,
	"availability" jsonb NOT NULL,
	"review_every_days" integer NOT NULL,
	"review_minutes" integer NOT NULL,
	"review_start_time" text,
	"pending_job_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "schedule_sessions_schedule_starts_at_idx" ON "schedule_sessions" ("schedule_id","starts_at");--> statement-breakpoint
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_schedule_id_schedules_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;