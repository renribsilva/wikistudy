CREATE TABLE "review_verb" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"verb" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "review_verb_created_at_idx" ON "review_verb" ("created_at");