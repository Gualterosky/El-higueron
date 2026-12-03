ALTER TABLE "contact_verification" ALTER COLUMN "contact_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "purpose" text NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "target" text NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_verification" ADD CONSTRAINT "contact_verification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_verification_target_idx" ON "contact_verification" USING btree ("target","purpose","created_at");--> statement-breakpoint
-- Signing in now needs a verified email: the team must not be locked out.
UPDATE "user" SET "email_verified" = true WHERE "role" IN ('administrador', 'staff');--> statement-breakpoint
-- Visitors that never proved their email sign in again, this time with a code.
DELETE FROM "session" USING "user"
WHERE "session"."user_id" = "user"."id"
  AND "user"."role" = 'visitante'
  AND NOT "user"."email_verified"
  AND "user"."email" NOT LIKE '%@phone.elhigueron.xyz';
