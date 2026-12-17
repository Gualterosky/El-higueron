CREATE TABLE "arrival_pass" (
	"code" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"activity" text NOT NULL,
	"people" integer NOT NULL,
	"climbers" integer NOT NULL,
	"nights" integer NOT NULL,
	"arrival_date" text NOT NULL,
	"emergency_name" text NOT NULL,
	"emergency_phone" text NOT NULL,
	"rules_accepted_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"entry_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "arrival_pass" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "arrival_pass" ADD CONSTRAINT "arrival_pass_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrival_pass" ADD CONSTRAINT "arrival_pass_entry_id_visitor_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."visitor_entry"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arrival_pass_user_id_idx" ON "arrival_pass" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "arrival_pass_arrival_date_idx" ON "arrival_pass" USING btree ("arrival_date");--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "arrival_pass" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);