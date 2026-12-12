CREATE TABLE "security_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "security_alert" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "security_alert" ADD CONSTRAINT "security_alert_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "security_alert_read_idx" ON "security_alert" USING btree ("read_at","created_at");--> statement-breakpoint
CREATE INDEX "security_alert_user_idx" ON "security_alert" USING btree ("user_id","kind","created_at");--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "security_alert" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);