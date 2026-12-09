ALTER TABLE "user_preferences" ADD COLUMN "custom_theme_name" text;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "custom_theme_description" text;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "custom_theme_colors" jsonb;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "is_custom_theme_active" boolean DEFAULT false NOT NULL;