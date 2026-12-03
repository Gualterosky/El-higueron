CREATE TABLE "account_closure" (
	"user_id" text PRIMARY KEY NOT NULL,
	"requested_at" timestamp NOT NULL,
	"delete_at" timestamp NOT NULL,
	"cancelled_at" timestamp,
	"locale" text DEFAULT 'es' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_closure" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_closure" ADD CONSTRAINT "account_closure_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_closure_delete_at_idx" ON "account_closure" USING btree ("delete_at");