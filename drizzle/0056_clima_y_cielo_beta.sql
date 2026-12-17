CREATE TABLE "weather_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"data" jsonb,
	"version" text,
	"last_modified" text,
	"checked_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "weather_cache" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "weather_night" (
	"date" text PRIMARY KEY NOT NULL,
	"forecast" jsonb,
	"observed" text[],
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "weather_night" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "weather_cache_expires_at_idx" ON "weather_cache" USING btree ("expires_at");--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "weather_cache" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "weather_night" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);