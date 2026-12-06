ALTER TABLE "camping_night_occupancy" ADD COLUMN "booked_tents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "camping_night_occupancy" ADD CONSTRAINT "camping_night_occupancy_tents_nonnegative" CHECK ("camping_night_occupancy"."booked_tents" >= 0);--> statement-breakpoint
-- Tents already held by active bookings, so cancelling one of them later frees the right number.
UPDATE camping_night_occupancy o SET booked_tents = held.tents
FROM (
  SELECT night::date::text AS date, sum(r.tent_count)::integer AS tents
  FROM reservation r,
    generate_series(r.arrival_date::date, r.departure_date::date - 1, interval '1 day') AS night
  WHERE r.type = 'camping' AND r.status IN ('pending', 'confirmed')
    AND r.occupancy_allocated_at IS NOT NULL AND r.tent_count > 0
  GROUP BY 1
) held
WHERE o.date = held.date;--> statement-breakpoint
-- Same as 0021, plus tents: each night also adds the booking's tents and fails with
-- camping_tents_exceeded when they pass the tents in the inventory that are not in maintenance.
-- The upsert locks that night's row, so two bookings for the same night cannot both take the last tent.
CREATE OR REPLACE FUNCTION claim_camping_nights(p_id text, p_check_price boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  capacity integer;
  current_price integer;
  tent_total integer;
  night date;
  occupied integer;
  tents_held integer;
BEGIN
  SELECT * INTO booking FROM reservation WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'camping_reservation_not_found'; END IF;
  IF booking.occupancy_allocated_at IS NOT NULL THEN RETURN; END IF;
  IF booking.type <> 'camping' OR booking.status NOT IN ('pending', 'confirmed')
    OR booking.number_of_people < 1 OR booking.nights IS NULL OR booking.nights NOT BETWEEN 1 AND 30
    OR booking.may_stay_extra OR booking.departure_date IS NULL
    OR booking.tent_count < 0
    OR booking.arrival_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR booking.departure_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  THEN
    RAISE EXCEPTION 'camping_invalid_stay';
  END IF;
  IF booking.departure_date::date - booking.arrival_date::date <> booking.nights THEN
    RAISE EXCEPTION 'camping_invalid_stay';
  END IF;

  -- Share-lock serializes capacity changes with new allocations.
  INSERT INTO site_settings(id) VALUES ('default') ON CONFLICT (id) DO NOTHING;
  SELECT camping_capacity_per_night, camping_price INTO capacity, current_price
  FROM site_settings WHERE id = 'default' FOR SHARE;
  IF p_check_price AND booking.entry_price_per_person_night IS DISTINCT FROM current_price THEN
    RAISE EXCEPTION 'camping_price_changed';
  END IF;
  SELECT count(*)::integer INTO tent_total FROM equipment_item
  WHERE category = 'carpa' AND deleted_at IS NULL AND status <> 'mantenimiento';
  FOR night IN SELECT generate_series(booking.arrival_date::date, booking.departure_date::date - 1, interval '1 day')::date ORDER BY 1 LOOP
    INSERT INTO camping_night_occupancy(date, booked_people, booked_tents)
    VALUES (night::text, booking.number_of_people, booking.tent_count)
    ON CONFLICT (date) DO UPDATE SET
      booked_people = camping_night_occupancy.booked_people + EXCLUDED.booked_people,
      booked_tents = camping_night_occupancy.booked_tents + EXCLUDED.booked_tents,
      updated_at = now()
    RETURNING booked_people, booked_tents INTO occupied, tents_held;
    IF capacity IS NOT NULL AND occupied > capacity THEN
      RAISE EXCEPTION 'camping_capacity_exceeded' USING ERRCODE = 'P0001';
    END IF;
    IF booking.tent_count > 0 AND tents_held > tent_total THEN
      RAISE EXCEPTION 'camping_tents_exceeded' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;
  UPDATE reservation SET occupancy_allocated_at = now() WHERE id = p_id;
END $$;
--> statement-breakpoint
-- Same as 0021; a cancellation now also gives back the booking's tents.
CREATE OR REPLACE FUNCTION change_camping_reservation(p_id text, p_target text, p_actor text, p_reason text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  night date;
BEGIN
  SELECT * INTO booking FROM reservation WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR booking.type <> 'camping' OR
    NOT ((p_target = 'confirmed' AND booking.status = 'pending') OR
         (p_target = 'cancelled' AND booking.status IN ('pending', 'confirmed'))) THEN
    RETURN false;
  END IF;
  IF p_target = 'cancelled' AND booking.occupancy_allocated_at IS NOT NULL THEN
    FOR night IN SELECT generate_series(booking.arrival_date::date, booking.departure_date::date - 1, interval '1 day')::date ORDER BY 1 LOOP
      UPDATE camping_night_occupancy SET
        booked_people = booked_people - booking.number_of_people,
        booked_tents = booked_tents - booking.tent_count,
        updated_at = now()
      WHERE date = night::text AND booked_people >= booking.number_of_people
        AND booked_tents >= booking.tent_count;
      IF NOT FOUND THEN RAISE EXCEPTION 'camping_occupancy_inconsistent'; END IF;
    END LOOP;
  END IF;
  UPDATE reservation SET status = p_target,
    calendar_sync_status = CASE WHEN calendar_sync_status = 'skipped' THEN 'skipped' ELSE 'pending' END
  WHERE id = p_id;
  INSERT INTO reservation_status_history(id, reservation_id, actor_user_id, previous_status, next_status, reason)
  VALUES (p_history_id, p_id, p_actor, booking.status, p_target, p_reason);
  IF booking.contact_email IS NOT NULL THEN
    INSERT INTO reservation_notification(id, reservation_id, kind)
    VALUES (p_id || ':' || p_target, p_id, p_target)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN true;
END $$;
