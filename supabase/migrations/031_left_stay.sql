-- 031_left_stay.sql: гостът натиска "Напуснахме стаята" в деня на напускане; чистачката вижда зелено "Свободно".
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS left_at timestamptz;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS left_at timestamptz;
