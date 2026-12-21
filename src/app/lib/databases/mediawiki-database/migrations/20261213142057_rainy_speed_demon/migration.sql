ALTER TABLE "mediawiki_account_creation_locks" DROP CONSTRAINT "mediawiki_account_creation_locks_user_id_key";--> statement-breakpoint
ALTER TABLE "mediawiki_account_creation_locks" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "mediawiki_account_creation_locks" ADD PRIMARY KEY ("user_id");