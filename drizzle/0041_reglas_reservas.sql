ALTER TABLE "site_settings" ADD COLUMN "max_online_nights" integer DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "group_size" integer DEFAULT 15;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "group_pending_hours" integer DEFAULT 24;--> statement-breakpoint
-- Same as 0029, but a group (group_size people or more) waits group_pending_hours instead of
-- pending_reservation_hours. The row is locked before deciding, so a request confirmed a moment
-- ago is never touched.
CREATE OR REPLACE FUNCTION expire_camping_reservation(p_id text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  max_hours integer;
  big integer;
  big_hours integer;
  people integer;
  wait_hours integer;
BEGIN
  SELECT pending_reservation_hours, group_size, group_pending_hours INTO max_hours, big, big_hours
  FROM site_settings WHERE id = 'default';
  SELECT number_of_people INTO people FROM reservation
  WHERE id = p_id AND type = 'camping' AND status = 'pending'
    AND arrival_date >= (now() AT TIME ZONE 'America/Bogota')::date::text
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  wait_hours := CASE
    WHEN big IS NOT NULL AND big_hours IS NOT NULL AND people >= big THEN big_hours
    ELSE max_hours
  END;
  IF wait_hours IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM reservation WHERE id = p_id AND created_at < now() - make_interval(hours => wait_hours);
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
