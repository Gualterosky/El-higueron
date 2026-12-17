CREATE TABLE "beta_climb_log" (
	"user_id" text NOT NULL,
	"route_id" text NOT NULL,
	"status" text NOT NULL,
	"done_on" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "beta_climb_log_user_id_route_id_pk" PRIMARY KEY("user_id","route_id")
);
--> statement-breakpoint
ALTER TABLE "beta_climb_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "beta_route_tip" (
	"id" text PRIMARY KEY NOT NULL,
	"route_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "beta_route_tip" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "community_join" (
	"post_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone,
	CONSTRAINT "community_join_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "community_join" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gift_voucher" (
	"code" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"people" integer NOT NULL,
	"nights" integer NOT NULL,
	"amount" integer NOT NULL,
	"recipient_name" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	"redeemed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "gift_voucher" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "beta_climb_log" ADD CONSTRAINT "beta_climb_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_route_tip" ADD CONSTRAINT "beta_route_tip_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_join" ADD CONSTRAINT "community_join_post_id_community_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_join" ADD CONSTRAINT "community_join_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_voucher" ADD CONSTRAINT "gift_voucher_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "beta_route_tip_route_id_idx" ON "beta_route_tip" USING btree ("route_id");--> statement-breakpoint
CREATE INDEX "gift_voucher_status_idx" ON "gift_voucher" USING btree ("status");--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_climb_log" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "beta_route_tip" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "community_join" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "gift_voucher" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);