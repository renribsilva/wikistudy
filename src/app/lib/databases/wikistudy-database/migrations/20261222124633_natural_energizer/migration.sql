CREATE TABLE "gules_preferences" (
	"user_id" uuid PRIMARY KEY,
	"pronoun" text DEFAULT 'ela' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gules_preferences" ADD CONSTRAINT "gules_preferences_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;