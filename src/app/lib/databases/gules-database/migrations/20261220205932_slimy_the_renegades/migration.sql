CREATE TABLE "exception_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"error_name" text,
	"message" text NOT NULL,
	"stack" text,
	"source" text NOT NULL,
	"input" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "exception_logs_created_at_idx" ON "exception_logs" ("created_at");--> statement-breakpoint
CREATE INDEX "exception_logs_source_idx" ON "exception_logs" ("source");