ALTER TABLE "reservation" ADD COLUMN "nights" integer;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "contact_phone" text;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "tent_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "entry_price_per_person_night" integer;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "tent_price_per_night" integer;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "estimated_total" integer;