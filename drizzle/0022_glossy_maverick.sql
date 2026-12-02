CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "boulder_post_contact_id_idx" ON "boulder_post" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "camping_post_contact_id_idx" ON "camping_post" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "climb_post_contact_id_idx" ON "climb_post" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "community_post_contact_id_idx" ON "community_post" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "contact_user_id_idx" ON "contact" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "equipment_item_category_idx" ON "equipment_item" USING btree ("category");--> statement-breakpoint
CREATE INDEX "equipment_post_contact_id_idx" ON "equipment_post" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "post_reply_contact_id_idx" ON "post_reply" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "reservation_contact_id_idx" ON "reservation" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "reservation_created_at_idx" ON "reservation" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");