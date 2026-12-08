-- 015_property_card.sql: карта на имота (собственик, цени, процент за управление, бележки)
-- Само нови колони и CHECK ограничения върху properties. Grants/RLS са покрити от 013.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS owner_name text,
  ADD COLUMN IF NOT EXISTS nightly_rate numeric(10,2),
  ADD COLUMN IF NOT EXISTS weekend_rate numeric(10,2),
  ADD COLUMN IF NOT EXISTS cleaning_fee numeric(10,2),
  ADD COLUMN IF NOT EXISTS min_stay integer,
  ADD COLUMN IF NOT EXISTS management_fee_pct numeric(5,2),
  ADD COLUMN IF NOT EXISTS property_notes text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS building text,
  ADD COLUMN IF NOT EXISTS capacity_guests integer;

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_city_len_check;
ALTER TABLE properties ADD CONSTRAINT properties_city_len_check
  CHECK (city IS NULL OR char_length(city) <= 100);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_building_len_check;
ALTER TABLE properties ADD CONSTRAINT properties_building_len_check
  CHECK (building IS NULL OR char_length(building) <= 200);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_capacity_guests_check;
ALTER TABLE properties ADD CONSTRAINT properties_capacity_guests_check
  CHECK (capacity_guests IS NULL OR (capacity_guests >= 1 AND capacity_guests <= 100));

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_nightly_rate_check;
ALTER TABLE properties ADD CONSTRAINT properties_nightly_rate_check
  CHECK (nightly_rate IS NULL OR nightly_rate >= 0);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_weekend_rate_check;
ALTER TABLE properties ADD CONSTRAINT properties_weekend_rate_check
  CHECK (weekend_rate IS NULL OR weekend_rate >= 0);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_cleaning_fee_check;
ALTER TABLE properties ADD CONSTRAINT properties_cleaning_fee_check
  CHECK (cleaning_fee IS NULL OR cleaning_fee >= 0);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_min_stay_check;
ALTER TABLE properties ADD CONSTRAINT properties_min_stay_check
  CHECK (min_stay IS NULL OR min_stay >= 1);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_management_fee_pct_check;
ALTER TABLE properties ADD CONSTRAINT properties_management_fee_pct_check
  CHECK (management_fee_pct IS NULL OR (management_fee_pct >= 0 AND management_fee_pct <= 100));

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_property_notes_len_check;
ALTER TABLE properties ADD CONSTRAINT properties_property_notes_len_check
  CHECK (property_notes IS NULL OR char_length(property_notes) <= 5000);

ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_owner_name_len_check;
ALTER TABLE properties ADD CONSTRAINT properties_owner_name_len_check
  CHECK (owner_name IS NULL OR char_length(owner_name) <= 200);
