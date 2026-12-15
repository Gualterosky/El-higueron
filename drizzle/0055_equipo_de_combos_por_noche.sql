CREATE TABLE "camping_night_equipment" (
	"date" text NOT NULL,
	"model_key" text NOT NULL,
	"booked_units" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "camping_night_equipment_date_model_key_pk" PRIMARY KEY("date","model_key"),
	CONSTRAINT "camping_night_equipment_nonnegative" CHECK ("camping_night_equipment"."booked_units" >= 0)
);
--> statement-breakpoint
ALTER TABLE "camping_night_equipment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "app_user_todo" ON "camping_night_equipment" AS PERMISSIVE FOR ALL TO "app_user" USING (true) WITH CHECK (true);
--> statement-breakpoint
-- What a booking's combos need, per model (never tents: those count in booked_tents). The key is
-- "category::name" in lower case with single spaces, written the same way for the items.
CREATE OR REPLACE FUNCTION camping_equipment_needs(p_combos jsonb)
RETURNS TABLE(model_key text, units integer) LANGUAGE sql IMMUTABLE AS $$
  SELECT (part->>'category') || '::' || regexp_replace(lower(btrim(part->>'name')), '[[:space:]]+', ' ', 'g'),
         sum((line->>'quantity')::integer * (part->>'quantity')::integer)::integer
  FROM jsonb_array_elements(coalesce(p_combos, '[]'::jsonb)) AS line,
       jsonb_array_elements(coalesce(line->'parts', '[]'::jsonb)) AS part
  WHERE part->>'category' <> 'carpa'
  GROUP BY 1
$$;
--> statement-breakpoint
-- Items of a model that can be rented: not deleted, not in maintenance. An item rented today
-- still counts: the booking is for another date (the same rule as the tents).
CREATE OR REPLACE FUNCTION camping_equipment_stock(p_model_key text) RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT count(*)::integer FROM equipment_item
  WHERE deleted_at IS NULL AND status <> 'mantenimiento'
    AND category || '::' || regexp_replace(lower(btrim(name)), '[[:space:]]+', ' ', 'g') = p_model_key
$$;
--> statement-breakpoint
-- Bookings that already hold their nights.
INSERT INTO camping_night_equipment(date, model_key, booked_units)
SELECT d::date::text, n.model_key, sum(n.units)::integer
FROM reservation r
CROSS JOIN LATERAL camping_equipment_needs(r.combos) n
CROSS JOIN LATERAL generate_series(r.arrival_date::date, r.departure_date::date - 1, interval '1 day') d
WHERE r.type = 'camping' AND r.status IN ('pending', 'confirmed')
  AND r.occupancy_allocated_at IS NOT NULL AND r.departure_date IS NOT NULL
GROUP BY 1, 2;
--> statement-breakpoint
-- Same as 0053, plus: the equipment of the combos is held per night and model, and the booking
-- fails (camping_equipment_exceeded) if a night would need more than the inventory has.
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
  need record;
  units_held integer;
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
    -- Models in key order, nights in date order: two bookings never wait for each other.
    FOR need IN SELECT * FROM camping_equipment_needs(booking.combos) ORDER BY model_key LOOP
      INSERT INTO camping_night_equipment(date, model_key, booked_units)
      VALUES (night::text, need.model_key, need.units)
      ON CONFLICT (date, model_key) DO UPDATE SET
        booked_units = camping_night_equipment.booked_units + EXCLUDED.booked_units,
        updated_at = now()
      RETURNING booked_units INTO units_held;
      IF units_held > camping_equipment_stock(need.model_key) THEN
        RAISE EXCEPTION 'camping_equipment_exceeded' USING ERRCODE = 'P0001';
      END IF;
    END LOOP;
  END LOOP;
  UPDATE reservation SET occupancy_allocated_at = now() WHERE id = p_id;
END $$;
--> statement-breakpoint
-- Same as 0042; a cancellation also gives back the equipment of the combos.
CREATE OR REPLACE FUNCTION change_camping_reservation(p_id text, p_target text, p_actor text, p_reason text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  tents integer;
  night date;
  need record;
BEGIN
  SELECT * INTO booking FROM reservation WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR booking.type <> 'camping' OR
    NOT ((p_target = 'confirmed' AND booking.status = 'pending') OR
         (p_target = 'cancelled' AND booking.status IN ('pending', 'confirmed'))) THEN
    RETURN false;
  END IF;
  tents := booking.tent_count + booking.combo_tent_count;
  IF p_target = 'cancelled' AND booking.occupancy_allocated_at IS NOT NULL THEN
    FOR night IN SELECT generate_series(booking.arrival_date::date, booking.departure_date::date - 1, interval '1 day')::date ORDER BY 1 LOOP
      UPDATE camping_night_occupancy SET
        booked_people = booked_people - booking.number_of_people,
        booked_tents = booked_tents - tents,
        updated_at = now()
      WHERE date = night::text AND booked_people >= booking.number_of_people
        AND booked_tents >= tents;
      IF NOT FOUND THEN RAISE EXCEPTION 'camping_occupancy_inconsistent'; END IF;
      FOR need IN SELECT * FROM camping_equipment_needs(booking.combos) ORDER BY model_key LOOP
        UPDATE camping_night_equipment SET
          booked_units = booked_units - need.units,
          updated_at = now()
        WHERE date = night::text AND model_key = need.model_key AND booked_units >= need.units;
        IF NOT FOUND THEN RAISE EXCEPTION 'camping_occupancy_inconsistent'; END IF;
      END LOOP;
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
