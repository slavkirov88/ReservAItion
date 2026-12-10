-- 020_booking_commission_pct.sql: процент комисионна на Booking по имот (празно = 18 %)
ALTER TABLE properties ADD COLUMN IF NOT EXISTS booking_commission_pct numeric(5,2);
ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_booking_commission_pct_check;
ALTER TABLE properties ADD CONSTRAINT properties_booking_commission_pct_check
  CHECK (booking_commission_pct IS NULL OR (booking_commission_pct >= 0 AND booking_commission_pct <= 100));
