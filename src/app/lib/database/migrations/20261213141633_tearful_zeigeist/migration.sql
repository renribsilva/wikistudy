ALTER TABLE "mediawiki_account_pending" DROP CONSTRAINT "mediawiki_account_pending_user_id_key";--> statement-breakpoint
ALTER TABLE "mediawiki_accounts" DROP CONSTRAINT "mediawiki_accounts_user_id_key";--> statement-breakpoint
ALTER TABLE "user_preferences" DROP CONSTRAINT "user_preferences_user_id_key";--> statement-breakpoint
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "email_verification_tokens_user_id_key";--> statement-breakpoint
ALTER TABLE "mediawiki_account_pending" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "mediawiki_accounts" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "user_preferences" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "email_verification_tokens" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "mediawiki_account_pending" ADD PRIMARY KEY ("user_id");--> statement-breakpoint
ALTER TABLE "mediawiki_accounts" ADD PRIMARY KEY ("user_id");--> statement-breakpoint
ALTER TABLE "user_preferences" ADD PRIMARY KEY ("user_id");--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD PRIMARY KEY ("user_id");