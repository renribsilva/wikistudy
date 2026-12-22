ALTER TABLE "password_reset_tokens" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD PRIMARY KEY ("user_id");