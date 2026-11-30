-- Run ONLY after applying drizzle/0021_useful_black_bolt.sql and reviewing
-- active camping rows. This script writes to Neon; do not run it automatically.
-- It aborts (and rolls back) if an active historical stay needs manual repair.
BEGIN;
DO $$
DECLARE
  booking reservation%ROWTYPE;
  today text := (now() AT TIME ZONE 'America/Bogota')::date::text;
BEGIN
  FOR booking IN
    SELECT * FROM reservation
    WHERE type = 'camping' AND status IN ('pending', 'confirmed')
      AND (
        departure_date IS NULL OR departure_date > today OR arrival_date >= today
        OR arrival_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR departure_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      )
      AND occupancy_allocated_at IS NULL
    ORDER BY arrival_date, id
  LOOP
    IF booking.nights IS NULL OR booking.nights NOT BETWEEN 1 AND 30
      OR booking.departure_date IS NULL OR booking.may_stay_extra
      OR booking.arrival_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      OR booking.departure_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    THEN
      RAISE EXCEPTION 'manual_review_required_for_reservation %', booking.id;
    END IF;
    PERFORM claim_camping_nights(booking.id);
  END LOOP;
END $$;
-- UUID-based older active requests can also be projected to Calendar once
-- credentials are configured. No event is sent by this SQL script.
UPDATE reservation
SET calendar_event_id = replace(id, '-', ''),
    calendar_sync_status = 'skipped'
WHERE type = 'camping' AND status IN ('pending', 'confirmed')
  AND (departure_date IS NULL OR departure_date > (now() AT TIME ZONE 'America/Bogota')::date::text
    OR arrival_date >= (now() AT TIME ZONE 'America/Bogota')::date::text)
  AND occupancy_allocated_at IS NOT NULL AND calendar_event_id IS NULL
  AND id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
COMMIT;

-- Check afterwards: active future rows must not be left out.
SELECT id, arrival_date, departure_date, nights, status
FROM reservation
WHERE type = 'camping' AND status IN ('pending', 'confirmed')
  AND (departure_date IS NULL OR departure_date > (now() AT TIME ZONE 'America/Bogota')::date::text
    OR arrival_date >= (now() AT TIME ZONE 'America/Bogota')::date::text)
  AND occupancy_allocated_at IS NULL;

SELECT id, arrival_date, departure_date, status
FROM reservation
WHERE type = 'camping' AND status NOT IN ('pending', 'confirmed', 'cancelled')
  AND (departure_date IS NULL OR departure_date > (now() AT TIME ZONE 'America/Bogota')::date::text
    OR arrival_date >= (now() AT TIME ZONE 'America/Bogota')::date::text);
