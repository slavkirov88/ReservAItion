-- 032_season_periods.sql: сезон с няколко периода (напр. юни и септември с една и съща цена)
-- Първият период остава в price_seasons.start_date/end_date; допълнителните са тук. Идемпотентна.

CREATE TABLE IF NOT EXISTS price_season_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES price_seasons(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE price_season_periods DROP CONSTRAINT IF EXISTS price_season_periods_dates_check;
ALTER TABLE price_season_periods ADD CONSTRAINT price_season_periods_dates_check CHECK (end_date >= start_date);
CREATE INDEX IF NOT EXISTS price_season_periods_season_idx ON price_season_periods(season_id);
CREATE INDEX IF NOT EXISTS price_season_periods_tenant_idx ON price_season_periods(tenant_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_season_periods TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_season_periods TO service_role;
REVOKE ALL ON public.price_season_periods FROM anon;
ALTER TABLE price_season_periods ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "price_season_periods_owner_all" ON price_season_periods;
CREATE POLICY "price_season_periods_owner_all" ON price_season_periods FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND season_id IN (SELECT id FROM price_seasons WHERE tenant_id = price_season_periods.tenant_id)
);
