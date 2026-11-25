CREATE TABLE "privacy_consent" (
	"id" text PRIMARY KEY NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"purpose" text NOT NULL,
	"policy_version" text NOT NULL,
	"accepted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_post" ADD COLUMN "public_contact_consent_at" timestamp;--> statement-breakpoint
CREATE INDEX "privacy_consent_subject_idx" ON "privacy_consent" USING btree ("subject_type","subject_id");