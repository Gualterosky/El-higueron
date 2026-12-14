ALTER TABLE "site_settings" ADD COLUMN "max_advance_days" integer DEFAULT 180 NOT NULL;--> statement-breakpoint
CREATE INDEX "reservation_contact_email_idx" ON "reservation" USING btree ("contact_email");--> statement-breakpoint
CREATE INDEX "reservation_contact_phone_idx" ON "reservation" USING btree ("contact_phone");--> statement-breakpoint
-- Same as 0042, plus the limits of a web request: one pending per contact and days ahead.
CREATE OR REPLACE FUNCTION claim_camping_nights(p_id text, p_check_price boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  capacity integer;
  current_price integer;
  tent_total integer;
  tents_asked integer;
  night date;
  occupied integer;
  tents_held integer;
  advance_days integer;
  today date := (now() AT TIME ZONE 'America/Bogota')::date;
BEGIN
  SELECT * INTO booking FROM reservation WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'camping_reservation_not_found'; END IF;
  IF booking.occupancy_allocated_at IS NOT NULL THEN RETURN; END IF;
  IF booking.type <> 'camping' OR booking.status NOT IN ('pending', 'confirmed')
    OR booking.number_of_people < 1 OR booking.nights IS NULL OR booking.nights NOT BETWEEN 1 AND 30
    OR booking.may_stay_extra OR booking.departure_date IS NULL
    OR booking.tent_count < 0 OR booking.combo_tent_count < 0
    OR booking.arrival_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR booking.departure_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  THEN
    RAISE EXCEPTION 'camping_invalid_stay';
  END IF;
  IF booking.departure_date::date - booking.arrival_date::date <> booking.nights THEN
    RAISE EXCEPTION 'camping_invalid_stay';
  END IF;
  tents_asked := booking.tent_count + booking.combo_tent_count;

  -- p_check_price is true only for a request of the web form: its two limits go here so
  -- that nothing can slip in between the check and the saved booking.
  IF p_check_price THEN
    -- One at a time per contact, always email first: two requests never wait for each other.
    IF booking.contact_email IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('reserva:email:' || booking.contact_email));
    END IF;
    IF booking.contact_phone IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('reserva:phone:' || booking.contact_phone));
    END IF;
    IF EXISTS (
      SELECT 1 FROM reservation other
      WHERE other.id <> booking.id AND other.type = 'camping' AND other.status = 'pending'
        AND other.departure_date > to_char(today, 'YYYY-MM-DD')
        AND (other.contact_email = booking.contact_email OR other.contact_phone = booking.contact_phone)
    ) THEN
      RAISE EXCEPTION 'camping_pending_exists';
    END IF;
    SELECT max_advance_days INTO advance_days FROM site_settings WHERE id = 'default';
    IF booking.arrival_date::date > today + coalesce(advance_days, 180) THEN
      RAISE EXCEPTION 'camping_too_far_ahead';
    END IF;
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
    VALUES (night::text, booking.number_of_people, tents_asked)
    ON CONFLICT (date) DO UPDATE SET
      booked_people = camping_night_occupancy.booked_people + EXCLUDED.booked_people,
      booked_tents = camping_night_occupancy.booked_tents + EXCLUDED.booked_tents,
      updated_at = now()
    RETURNING booked_people, booked_tents INTO occupied, tents_held;
    IF capacity IS NOT NULL AND occupied > capacity THEN
      RAISE EXCEPTION 'camping_capacity_exceeded' USING ERRCODE = 'P0001';
    END IF;
    IF tents_asked > 0 AND tents_held > tent_total THEN
      RAISE EXCEPTION 'camping_tents_exceeded' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;
  UPDATE reservation SET occupancy_allocated_at = now() WHERE id = p_id;
END $$;
