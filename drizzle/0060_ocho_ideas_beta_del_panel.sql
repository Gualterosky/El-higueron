CREATE TABLE "beta_family_answer" (
	"key" text PRIMARY KEY NOT NULL,
	"answer" text NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_family_answer" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_minga" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"minga_date" text NOT NULL,
	"start_time" text NOT NULL,
	"hours" integer NOT NULL,
	"capacity" integer NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_minga" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_minga_join" (
	"minga_id" text NOT NULL,
	"user_id" text NOT NULL,
	"attended" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "beta_minga_join_minga_id_user_id_pk" PRIMARY KEY("minga_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "beta_minga_join" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_nearby_place" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"minutes" integer,
	"contact" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_nearby_place" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_parking_vehicle" (
	"id" text PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_parking_vehicle" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_short_trail" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"difficulty" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"distance_m" integer NOT NULL,
	"gain_m" integer NOT NULL,
	"minutes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_short_trail" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "beta_family_answer" ADD CONSTRAINT "beta_family_answer_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_minga" ADD CONSTRAINT "beta_minga_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_minga_join" ADD CONSTRAINT "beta_minga_join_minga_id_beta_minga_id_fk" FOREIGN KEY ("minga_id") REFERENCES "public"."beta_minga"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_minga_join" ADD CONSTRAINT "beta_minga_join_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_parking_vehicle" ADD CONSTRAINT "beta_parking_vehicle_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "beta_minga_date_idx" ON "beta_minga" USING btree ("minga_date");--> statement-breakpoint
CREATE INDEX "beta_minga_join_user_id_idx" ON "beta_minga_join" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "beta_parking_vehicle_date_idx" ON "beta_parking_vehicle" USING btree ("date");--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_family_answer" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_minga" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_minga_join" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_nearby_place" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_parking_vehicle" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_setting" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_short_trail" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);