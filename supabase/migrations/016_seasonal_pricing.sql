-- 016_seasonal_pricing.sql: сезони, цени по имот за сезон, такса за домашен любимец и намаление
-- Нови таблици price_seasons и property_season_rates; нови колони в properties и reservations. Идемпотентна.

CREATE TABLE IF NOT EXISTS price_seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE price_seasons DROP CONSTRAINT IF EXISTS price_seasons_dates_check;
ALTER TABLE price_seasons ADD CONSTRAINT price_seasons_dates_check CHECK (end_date >= start_date);
CREATE INDEX IF NOT EXISTS price_seasons_tenant_start_idx ON price_seasons(tenant_id, start_date);

CREATE TABLE IF NOT EXISTS property_season_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES price_seasons(id) ON DELETE CASCADE,
  nightly_rate numeric(10,2) NOT NULL,
  weekend_rate numeric(10,2),
  created_at timestamptz DEFAULT now(),
  UNIQUE (property_id, season_id)
);
ALTER TABLE property_season_rates DROP CONSTRAINT IF EXISTS property_season_rates_nightly_check;
ALTER TABLE property_season_rates ADD CONSTRAINT property_season_rates_nightly_check CHECK (nightly_rate >= 0);
ALTER TABLE property_season_rates DROP CONSTRAINT IF EXISTS property_season_rates_weekend_check;
ALTER TABLE property_season_rates ADD CONSTRAINT property_season_rates_weekend_check
  CHECK (weekend_rate IS NULL OR weekend_rate >= 0);
CREATE INDEX IF NOT EXISTS property_season_rates_season_idx ON property_season_rates(season_id);

-- Grants + RLS по шаблона от 013/014. Без anon.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_seasons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_seasons TO service_role;
REVOKE ALL ON public.price_seasons FROM anon;
ALTER TABLE price_seasons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "price_seasons_owner_all" ON price_seasons;
CREATE POLICY "price_seasons_owner_all" ON price_seasons FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_season_rates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_season_rates TO service_role;
REVOKE ALL ON public.property_season_rates FROM anon;
ALTER TABLE property_season_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "property_season_rates_owner_all" ON property_season_rates;
CREATE POLICY "property_season_rates_owner_all" ON property_season_rates FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND property_id IN (SELECT id FROM properties WHERE tenant_id = property_season_rates.tenant_id)
  AND season_id IN (SELECT id FROM price_seasons WHERE tenant_id = property_season_rates.tenant_id)
);

-- Домашни любимци по имот
ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS pets_allowed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pet_fee numeric(10,2),
  ADD COLUMN IF NOT EXISTS pet_fee_mode text NOT NULL DEFAULT 'stay';
ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_pet_fee_check;
ALTER TABLE properties ADD CONSTRAINT properties_pet_fee_check CHECK (pet_fee IS NULL OR pet_fee >= 0);
ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_pet_fee_mode_check;
ALTER TABLE properties ADD CONSTRAINT properties_pet_fee_mode_check CHECK (pet_fee_mode IN ('stay', 'night'));

-- Домашен любимец и ръчно намаление при резервация
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS has_pet boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2);
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_discount_amount_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_discount_amount_check
  CHECK (discount_amount IS NULL OR discount_amount >= 0);
