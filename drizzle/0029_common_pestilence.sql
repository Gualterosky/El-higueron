ALTER TABLE "site_settings" ADD COLUMN "pending_reservation_hours" integer;--> statement-breakpoint
-- A visitor cancels their own booking. Only through an email proved with a code:
-- phones are not verified, so a phone must not be enough to cancel.
CREATE FUNCTION cancel_camping_by_visitor(p_id text, p_user text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM reservation r JOIN contact c ON c.id = r.contact_id
  WHERE r.id = p_id AND c.user_id = p_user AND c.email IS NOT NULL AND c.email_verified
    AND r.type = 'camping' AND r.status IN ('pending', 'confirmed')
    AND r.arrival_date > (now() AT TIME ZONE 'America/Bogota')::date::text
  FOR UPDATE OF r;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT change_camping_reservation(p_id, 'cancelled', p_user, 'cancelled_by_visitor', p_history_id) THEN
    RETURN false;
  END IF;
  INSERT INTO reservation_notification(id, reservation_id, kind)
  VALUES (p_id || ':cancelled_admin', p_id, 'cancelled_admin') ON CONFLICT (id) DO NOTHING;
  RETURN true;
END $$;
--> statement-breakpoint
-- Releases one pending request that nobody confirmed in time. It reads the setting
-- itself and locks the row first, so a request confirmed a moment ago is never touched.
CREATE FUNCTION expire_camping_reservation(p_id text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  max_hours integer;
BEGIN
  SELECT pending_reservation_hours INTO max_hours FROM site_settings WHERE id = 'default';
  IF max_hours IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM reservation
  WHERE id = p_id AND type = 'camping' AND status = 'pending'
    AND created_at < now() - make_interval(hours => max_hours)
    AND arrival_date >= (now() AT TIME ZONE 'America/Bogota')::date::text
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT change_camping_reservation(p_id, 'cancelled', NULL, 'expired', p_history_id) THEN
    RETURN false;
  END IF;
  -- The customer gets its own text instead of the cancellation one.
  UPDATE reservation_notification SET kind = 'expired' WHERE id = p_id || ':cancelled';
  INSERT INTO reservation_notification(id, reservation_id, kind)
  VALUES (p_id || ':expired_admin', p_id, 'expired_admin') ON CONFLICT (id) DO NOTHING;
  RETURN true;
END $$;
