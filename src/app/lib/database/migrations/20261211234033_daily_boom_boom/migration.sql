ALTER TABLE "users" ADD COLUMN "password_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_attempts_window_start" timestamp;