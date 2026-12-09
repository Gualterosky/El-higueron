ALTER TABLE "contact_verification" ADD COLUMN "confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "whatsapp_user_id" text;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "payload" jsonb;--> statement-breakpoint
CREATE INDEX "contact_verification_token_idx" ON "contact_verification" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "contact_verification_whatsapp_idx" ON "contact_verification" USING btree ("whatsapp_user_id");