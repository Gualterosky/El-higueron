CREATE INDEX "chat_session_updated_at_idx" ON "chat_session" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "contact_last_seen_at_idx" ON "contact" USING btree ("last_seen_at");