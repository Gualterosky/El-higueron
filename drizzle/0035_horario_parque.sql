ALTER TABLE "site_settings" ADD COLUMN "weekday_open" text DEFAULT '07:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "weekday_close" text DEFAULT '17:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "weekend_open" text DEFAULT '07:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "weekend_close" text DEFAULT '18:00' NOT NULL;