CREATE TABLE "visitor_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"activity" text NOT NULL,
	"people" integer NOT NULL,
	"climbers" integer NOT NULL,
	"entry_date" text NOT NULL,
	"entry_time" text NOT NULL,
	"departure_date" text,
	"nights" integer DEFAULT 0 NOT NULL,
	"unit_price" integer NOT NULL,
	"expected_total" integer NOT NULL,
	"amount_paid" integer NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"registered_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "visitor_entry_people_check" CHECK ("visitor_entry"."people" > 0 AND "visitor_entry"."climbers" BETWEEN 0 AND "visitor_entry"."people")
);
--> statement-breakpoint
ALTER TABLE "visitor_entry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "visitor_entry" ADD CONSTRAINT "visitor_entry_registered_by_user_id_user_id_fk" FOREIGN KEY ("registered_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "visitor_entry_entry_date_idx" ON "visitor_entry" USING btree ("entry_date");
