CREATE TABLE "wall_maintenance_log" (
	"id" text PRIMARY KEY NOT NULL,
	"route_id" text NOT NULL,
	"bolt_numbers" integer[] NOT NULL,
	"change_date" text NOT NULL,
	"anchor_type" text,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wall_maintenance_log" ADD CONSTRAINT "wall_maintenance_log_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wall_maintenance_log_route_id_idx" ON "wall_maintenance_log" USING btree ("route_id");--> statement-breakpoint
CREATE INDEX "wall_maintenance_log_change_date_idx" ON "wall_maintenance_log" USING btree ("change_date");