-- 034_cleaned_stay.sql: чистачката натиска "Изчистено" след смяна; управителят вижда кога имотът е готов за настаняване.
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS cleaned_at timestamptz;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS cleaned_at timestamptz;
