-- 033_stay_promos.sql: промоции за дълъг престой ("4 за 3", "7 за 5", "-10 %") по сезони. Идемпотентна.

CREATE TABLE IF NOT EXISTS stay_promos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('free_nights', 'percent')),
  min_nights int NOT NULL CHECK (min_nights >= 1),
  pay_nights int,
  percent numeric(5,2),
  season_ids uuid[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE stay_promos DROP CONSTRAINT IF EXISTS stay_promos_values_check;
ALTER TABLE stay_promos ADD CONSTRAINT stay_promos_values_check CHECK (
  (kind = 'free_nights' AND pay_nights IS NOT NULL AND pay_nights >= 1 AND pay_nights < min_nights)
  OR (kind = 'percent' AND percent IS NOT NULL AND percent > 0 AND percent <= 100)
);
CREATE INDEX IF NOT EXISTS stay_promos_tenant_idx ON stay_promos(tenant_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stay_promos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stay_promos TO service_role;
REVOKE ALL ON public.stay_promos FROM anon;
ALTER TABLE stay_promos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "stay_promos_owner_all" ON stay_promos;
CREATE POLICY "stay_promos_owner_all" ON stay_promos FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
);
