CREATE TABLE "camping_night_occupancy" (
	"date" text PRIMARY KEY NOT NULL,
	"booked_people" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "camping_night_occupancy_nonnegative" CHECK ("camping_night_occupancy"."booked_people" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reservation_notification" (
	"id" text PRIMARY KEY NOT NULL,
	"reservation_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp,
	"last_error" text,
	"sent_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservation_status_history" (
	"id" text PRIMARY KEY NOT NULL,
	"reservation_id" text NOT NULL,
	"actor_user_id" text,
	"previous_status" text NOT NULL,
	"next_status" text NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "locale" text DEFAULT 'es' NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "occupancy_allocated_at" timestamp;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "calendar_event_id" text;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "calendar_sync_status" text DEFAULT 'skipped' NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "calendar_sync_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "calendar_sync_error" text;--> statement-breakpoint
ALTER TABLE "reservation" ADD COLUMN "calendar_synced_at" timestamp;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "camping_capacity_per_night" integer;--> statement-breakpoint
ALTER TABLE "reservation_notification" ADD CONSTRAINT "reservation_notification_reservation_id_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_status_history" ADD CONSTRAINT "reservation_status_history_reservation_id_reservation_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_status_history" ADD CONSTRAINT "reservation_status_history_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reservation_notification_status_idx" ON "reservation_notification" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reservation_notification_reservation_idx" ON "reservation_notification" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "reservation_status_history_reservation_idx" ON "reservation_status_history" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "reservation_type_status_arrival_idx" ON "reservation" USING btree ("type","status","arrival_date");
--> statement-breakpoint
CREATE FUNCTION claim_camping_nights(p_id text, p_check_price boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  booking reservation%ROWTYPE;
  capacity integer;
  current_price integer;
  night date;
  occupied integer;
BEGIN
  SELECT * INTO booking FROM reservation WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'camping_reservation_not_found'; END IF;
  IF booking.occupancy_allocated_at IS NOT NULL THEN RETURN; END IF;
  IF booking.type <> 'camping' OR booking.status NOT IN ('pending', 'confirmed')
    OR booking.number_of_people < 1 OR booking.nights IS NULL OR booking.nights NOT BETWEEN 1 AND 30
    OR booking.may_stay_extra OR booking.departure_date IS NULL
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
  FOR night IN SELECT generate_series(booking.arrival_date::date, booking.departure_date::date - 1, interval '1 day')::date ORDER BY 1 LOOP
    INSERT INTO camping_night_occupancy(date, booked_people)
    VALUES (night::text, booking.number_of_people)
    ON CONFLICT (date) DO UPDATE SET
      booked_people = camping_night_occupancy.booked_people + EXCLUDED.booked_people,
      updated_at = now()
    RETURNING booked_people INTO occupied;
    IF capacity IS NOT NULL AND occupied > capacity THEN
      RAISE EXCEPTION 'camping_capacity_exceeded' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;
  UPDATE reservation SET occupancy_allocated_at = now() WHERE id = p_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION change_camping_reservation(p_id text, p_target text, p_actor text, p_reason text, p_history_id text)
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
        booked_people = booked_people - booking.number_of_people, updated_at = now()
      WHERE date = night::text AND booked_people >= booking.number_of_people;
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
--> statement-breakpoint
CREATE FUNCTION set_camping_capacity(p_capacity integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  today text := (now() AT TIME ZONE 'America/Bogota')::date::text;
BEGIN
  IF p_capacity IS NOT NULL AND p_capacity NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'camping_invalid_capacity';
  END IF;
  INSERT INTO site_settings(id) VALUES ('default') ON CONFLICT (id) DO NOTHING;
  PERFORM id FROM site_settings WHERE id = 'default' FOR UPDATE;
  IF p_capacity IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM reservation
      WHERE type = 'camping' AND status IN ('pending', 'confirmed')
        AND occupancy_allocated_at IS NULL
        AND (
          departure_date IS NULL OR departure_date > today OR arrival_date >= today
          OR arrival_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          OR departure_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        )
    ) OR EXISTS (
      SELECT 1 FROM reservation
      WHERE type = 'camping' AND status NOT IN ('pending', 'confirmed', 'cancelled')
        AND (departure_date IS NULL OR departure_date > today OR arrival_date >= today)
    ) THEN
      RAISE EXCEPTION 'camping_legacy_unallocated';
    END IF;
    IF EXISTS (SELECT 1 FROM camping_night_occupancy
      WHERE date >= today AND booked_people > p_capacity) THEN
      RAISE EXCEPTION 'camping_capacity_below_booked';
    END IF;
  END IF;
  UPDATE site_settings SET camping_capacity_per_night = p_capacity, updated_at = now()
  WHERE id = 'default';
END $$;