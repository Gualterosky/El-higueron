CREATE TABLE "session_label" (
	"session_id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "session_label_length" CHECK (char_length("session_label"."label") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "session_label" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_label" ADD CONSTRAINT "session_label_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "session_label" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);