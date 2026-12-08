-- 017_no_double_booking.sql: база данните сама отказват две активни резервации за един имот в застъпващи се дати.
-- Важи за hold и confirmed с зададен имот. Ден на напускане = ден на настаняване е позволен ([) интервал).
-- Booking/Airbnb блокове (external_blocks) не са включени: те идват по iCal със закъснение и не бива да чупят синхрона.
-- Проверено преди писане: в production няма застъпващи се такива резервации.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_no_overlap;
ALTER TABLE reservations ADD CONSTRAINT reservations_no_overlap
  EXCLUDE USING gist (
    property_id WITH =,
    tstzrange(check_in_date, check_out_date, '[)') WITH &&
  )
  WHERE (property_id IS NOT NULL AND status IN ('hold', 'confirmed'));
