CREATE TABLE "media_deletion" (
	"url" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media_deletion" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- True while the visitor has a pending or confirmed booking whose stay is not over.
CREATE FUNCTION account_has_active_booking(p_user text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM reservation r JOIN contact c ON c.id = r.contact_id
    WHERE c.user_id = p_user AND (c.email IS NULL OR c.email_verified)
      AND r.status IN ('pending', 'confirmed')
      AND coalesce(nullif(r.departure_date, ''), r.arrival_date) >= (now() AT TIME ZONE 'America/Bogota')::date::text
  )
$$;
--> statement-breakpoint
-- Deletes one closed account for good, everything or nothing. Posts, replies and
-- bookings only through an email proved with a code: a phone is not verified, and it
-- must not be enough to delete what another person wrote. Bookings that were ever
-- confirmed are kept: they may have been paid.
CREATE FUNCTION delete_closed_account(p_user text, p_now timestamp) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  own_contacts text[];
  media text[];
  old_bookings text[];
BEGIN
  PERFORM 1 FROM account_closure a JOIN "user" u ON u.id = a.user_id
  WHERE a.user_id = p_user AND a.cancelled_at IS NULL AND a.delete_at <= p_now AND u.role = 'visitante'
    -- Whoever signed in after closing is using the account.
    AND NOT EXISTS (SELECT 1 FROM session s WHERE s.user_id = p_user AND s.created_at > a.requested_at)
  FOR UPDATE;
  IF NOT FOUND OR account_has_active_booking(p_user) THEN RETURN false; END IF;

  SELECT coalesce(array_agg(id), '{}') INTO own_contacts
  FROM contact WHERE user_id = p_user AND email IS NOT NULL AND email_verified;

  SELECT coalesce(array_agg(DISTINCT url), '{}') INTO media FROM (
    SELECT unnest(media_urls) AS url FROM climb_post WHERE contact_id = ANY(own_contacts)
    UNION SELECT unnest(media_urls) FROM camping_post WHERE contact_id = ANY(own_contacts)
    UNION SELECT unnest(media_urls) FROM boulder_post WHERE contact_id = ANY(own_contacts)
  ) AS own_media;

  DELETE FROM post_reply p USING (
    SELECT 'muro' AS type, id FROM climb_post WHERE contact_id = ANY(own_contacts)
    UNION ALL SELECT 'camping', id FROM camping_post WHERE contact_id = ANY(own_contacts)
    UNION ALL SELECT 'boulder', id FROM boulder_post WHERE contact_id = ANY(own_contacts)
    UNION ALL SELECT 'equipos', id FROM equipment_post WHERE contact_id = ANY(own_contacts)
    UNION ALL SELECT 'comunidad', id FROM community_post WHERE contact_id = ANY(own_contacts)
  ) AS own_post WHERE p.post_type = own_post.type AND p.post_id = own_post.id;
  DELETE FROM post_reply WHERE contact_id = ANY(own_contacts);
  DELETE FROM climb_post WHERE contact_id = ANY(own_contacts);
  DELETE FROM camping_post WHERE contact_id = ANY(own_contacts);
  DELETE FROM boulder_post WHERE contact_id = ANY(own_contacts);
  DELETE FROM equipment_post WHERE contact_id = ANY(own_contacts);
  DELETE FROM community_post WHERE contact_id = ANY(own_contacts);

  -- A file that another post also shows stays.
  INSERT INTO media_deletion(url) SELECT m.url FROM unnest(media) AS m(url)
  WHERE NOT EXISTS (SELECT 1 FROM climb_post WHERE m.url = ANY(media_urls))
    AND NOT EXISTS (SELECT 1 FROM camping_post WHERE m.url = ANY(media_urls))
    AND NOT EXISTS (SELECT 1 FROM boulder_post WHERE m.url = ANY(media_urls))
  ON CONFLICT (url) DO NOTHING;

  SELECT coalesce(array_agg(r.id), '{}') INTO old_bookings FROM reservation r
  WHERE r.contact_id = ANY(own_contacts) AND r.status <> 'confirmed'
    AND NOT EXISTS (
      SELECT 1 FROM reservation_status_history h
      WHERE h.reservation_id = r.id AND 'confirmed' IN (h.previous_status, h.next_status)
    );
  DELETE FROM reservation_notification WHERE reservation_id = ANY(old_bookings);
  DELETE FROM reservation_status_history WHERE reservation_id = ANY(old_bookings);
  DELETE FROM reservation WHERE id = ANY(old_bookings);

  DELETE FROM contact c WHERE c.id = ANY(own_contacts)
    AND NOT EXISTS (SELECT 1 FROM reservation r WHERE r.contact_id = c.id);
  -- Whoever registers later with that email must prove it again.
  UPDATE contact SET user_id = NULL, email_verified = false, updated_at = p_now WHERE user_id = p_user;
  DELETE FROM "user" WHERE id = p_user;
  RETURN true;
END $$;
