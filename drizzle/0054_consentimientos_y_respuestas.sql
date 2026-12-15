-- Repeated consents (same subject, purpose and notice version): the first one stays.
DELETE FROM privacy_consent a USING privacy_consent b
WHERE a.subject_type = b.subject_type AND a.subject_id = b.subject_id AND a.purpose = b.purpose
  AND a.policy_version = b.policy_version AND (a.accepted_at, a.id) > (b.accepted_at, b.id);--> statement-breakpoint
DROP INDEX "privacy_consent_subject_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "privacy_consent_once_idx" ON "privacy_consent" USING btree ("subject_type","subject_id","purpose","policy_version");--> statement-breakpoint
-- A reply has no foreign key (posts live in five tables): these triggers delete it with its post.
CREATE OR REPLACE FUNCTION delete_post_replies() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM post_reply WHERE post_type = TG_ARGV[0] AND post_id = OLD.id;
  RETURN OLD;
END $$;--> statement-breakpoint
CREATE TRIGGER climb_post_delete_replies AFTER DELETE ON climb_post
FOR EACH ROW EXECUTE FUNCTION delete_post_replies('muro');--> statement-breakpoint
CREATE TRIGGER camping_post_delete_replies AFTER DELETE ON camping_post
FOR EACH ROW EXECUTE FUNCTION delete_post_replies('camping');--> statement-breakpoint
CREATE TRIGGER boulder_post_delete_replies AFTER DELETE ON boulder_post
FOR EACH ROW EXECUTE FUNCTION delete_post_replies('boulder');--> statement-breakpoint
CREATE TRIGGER equipment_post_delete_replies AFTER DELETE ON equipment_post
FOR EACH ROW EXECUTE FUNCTION delete_post_replies('equipos');--> statement-breakpoint
CREATE TRIGGER community_post_delete_replies AFTER DELETE ON community_post
FOR EACH ROW EXECUTE FUNCTION delete_post_replies('comunidad');--> statement-breakpoint
-- Replies left behind by posts deleted before these triggers.
DELETE FROM post_reply r WHERE
  (r.post_type = 'muro' AND NOT EXISTS (SELECT 1 FROM climb_post p WHERE p.id = r.post_id)) OR
  (r.post_type = 'camping' AND NOT EXISTS (SELECT 1 FROM camping_post p WHERE p.id = r.post_id)) OR
  (r.post_type = 'boulder' AND NOT EXISTS (SELECT 1 FROM boulder_post p WHERE p.id = r.post_id)) OR
  (r.post_type = 'equipos' AND NOT EXISTS (SELECT 1 FROM equipment_post p WHERE p.id = r.post_id)) OR
  (r.post_type = 'comunidad' AND NOT EXISTS (SELECT 1 FROM community_post p WHERE p.id = r.post_id));
