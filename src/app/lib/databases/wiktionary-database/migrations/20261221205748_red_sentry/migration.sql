CREATE TABLE "wiktionary_hidden_sections" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "wiktionary_hidden_sections_normalized_name_unique" ON "wiktionary_hidden_sections" ("normalized_name");