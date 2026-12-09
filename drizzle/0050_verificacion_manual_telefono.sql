CREATE TABLE "phone_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"purpose" text NOT NULL,
	"phone" text NOT NULL,
	"code" text NOT NULL,
	"locale" text DEFAULT 'es' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"previous_phone" text,
	"previous_phone_verified" boolean,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"reject_reason" text,
	"note" text,
	"reverted_by" text,
	"reverted_at" timestamp,
	"revert_reason" text,
	"password_changed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "phone_verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP INDEX "contact_verification_token_idx";--> statement-breakpoint
ALTER TABLE "phone_verification" ADD CONSTRAINT "phone_verification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_verification" ADD CONSTRAINT "phone_verification_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_verification" ADD CONSTRAINT "phone_verification_reverted_by_user_id_fk" FOREIGN KEY ("reverted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "phone_verification_status_idx" ON "phone_verification" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "phone_verification_user_idx" ON "phone_verification" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "phone_verification_phone_idx" ON "phone_verification" USING btree ("phone","purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "phone_verification_pending_idx" ON "phone_verification" USING btree ("phone") WHERE "phone_verification"."status" = 'pending';--> statement-breakpoint
DELETE FROM "contact_verification" WHERE "channel" = 'phone';--> statement-breakpoint
ALTER TABLE "contact_verification" DROP COLUMN "confirmed_at";--> statement-breakpoint
ALTER TABLE "contact_verification" DROP COLUMN "payload";--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "phone_verification" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);