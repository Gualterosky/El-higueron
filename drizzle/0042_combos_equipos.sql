CREATE TABLE "equipment_combo" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"image_url" text,
	"details" text,
	"active" boolean DEFAULT true NOT NULL,
	"show_in_reservations" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "equipment_combo_price_nonnegative" CHECK ("equipment_combo"."price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "equipment_combo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "equipment_combo_part" (
	"id" text PRIMARY KEY NOT NULL,
	"combo_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"category" text NOT NULL,
	"model_name" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price" integer NOT NULL,
	CONSTRAINT "equipment_combo_part_quantity_positive" CHECK ("equipment_combo_part"."quantity" >= 1),
	CONSTRAINT "equipment_combo_part_unit_price_nonnegative" CHECK ("equipment_combo_part"."unit_price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "equipment_combo_part" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "equipment_combo_rental" (
	"id" text PRIMARY KEY NOT NULL,
	"combo_id" text,
	"combo_name" text NOT NULL,
	"price" integer NOT NULL,
	"rented_at" text NOT NULL,
	"registered_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "equipment_combo_rental" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "equipment_item_rental" ADD COLUMN "list_price" integer;--> statement-breakpoint
ALTER TABLE "equipment_item_rental" ADD COLUMN "combo_rental_id" text;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "combos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "combo_tent_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "equipment_combo_part" ADD CONSTRAINT "equipment_combo_part_combo_id_equipment_combo_id_fk" FOREIGN KEY ("combo_id") REFERENCES "public"."equipment_combo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_combo_rental" ADD CONSTRAINT "equipment_combo_rental_combo_id_equipment_combo_id_fk" FOREIGN KEY ("combo_id") REFERENCES "public"."equipment_combo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_combo_rental" ADD CONSTRAINT "equipment_combo_rental_registered_by_user_id_user_id_fk" FOREIGN KEY ("registered_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_combo_part_combo_id_idx" ON "equipment_combo_part" USING btree ("combo_id");--> statement-breakpoint
CREATE INDEX "equipment_combo_rental_combo_id_idx" ON "equipment_combo_rental" USING btree ("combo_id");--> statement-breakpoint
ALTER TABLE "equipment_item_rental" ADD CONSTRAINT "equipment_item_rental_combo_rental_id_equipment_combo_rental_id_fk" FOREIGN KEY ("combo_rental_id") REFERENCES "public"."equipment_combo_rental"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_item_rental_combo_rental_id_idx" ON "equipment_item_rental" USING btree ("combo_rental_id");--> statement-breakpoint
-- Renting a combo (section 6.b.3): every item is taken in one go or none is. The UPDATE locks
-- each row, so an item rented alone at the same moment cannot also go out in the combo; when
-- fewer rows than items could be taken, the whole call is undone (equipment_not_available).
CREATE OR REPLACE FUNCTION rent_equipment_combo(
  p_combo_rental_id text, p_combo_id text, p_rented_at text, p_user_id text,
  p_item_ids text[], p_prices integer[], p_rental_ids text[]
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  combo equipment_combo%ROWTYPE;
  wanted integer := coalesce(array_length(p_item_ids, 1), 0);
  claimed integer;
BEGIN
  SELECT * INTO combo FROM equipment_combo WHERE id = p_combo_id AND deleted_at IS NULL AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'equipment_combo_unavailable'; END IF;
  IF wanted < 2 OR wanted <> coalesce(array_length(p_prices, 1), 0)
    OR wanted <> coalesce(array_length(p_rental_ids, 1), 0)
    OR EXISTS (SELECT 1 FROM unnest(p_prices) AS price WHERE price IS NULL OR price < 0)
  THEN
    RAISE EXCEPTION 'equipment_combo_invalid';
  END IF;
  UPDATE equipment_item SET status = 'rentado', updated_at = now()
  WHERE id = ANY(p_item_ids) AND status = 'disponible' AND deleted_at IS NULL;
  GET DIAGNOSTICS claimed = ROW_COUNT;
  IF claimed <> wanted THEN RAISE EXCEPTION 'equipment_not_available'; END IF;
  INSERT INTO equipment_combo_rental(id, combo_id, combo_name, price, rented_at, registered_by_user_id)
  VALUES (p_combo_rental_id, combo.id, combo.name, (SELECT sum(price)::integer FROM unnest(p_prices) AS price),
    p_rented_at, p_user_id);
  INSERT INTO equipment_item_rental(id, item_id, rented_at, price, list_price, combo_rental_id, registered_by_user_id)
  SELECT r.rental_id, r.item_id, p_rented_at, r.price, i.price, p_combo_rental_id, p_user_id
  FROM unnest(p_rental_ids, p_item_ids, p_prices) AS r(rental_id, item_id, price)
  JOIN equipment_item i ON i.id = r.item_id;
END $$;
--> statement-breakpoint
-- Same as 0038, but the tents inside the booking's combos (combo_tent_count) are held too.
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
--> statement-breakpoint
-- Same as 0038; a cancellation also gives back the tents of the booking's combos.
CREATE OR REPLACE FUNCTION change_camping_reservation(p_id text, p_target text, p_actor text, p_reason text, p_history_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  tents integer;
  night date;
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
