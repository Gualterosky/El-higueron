CREATE TABLE "equipment_category" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_en" text DEFAULT '' NOT NULL,
	"has_sizes" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "equipment_category" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "equipment_category" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);