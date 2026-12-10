-- 023_property_appliances.sql: уредите в имота с инструкции за госта
-- Идемпотентна. RLS по шаблона на 018. Снимките и клиповете са в guest_media (owner_type = 'appliance').

CREATE TABLE IF NOT EXISTS property_appliances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 3000),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 200),
  instructions_en text NOT NULL DEFAULT '' CHECK (char_length(instructions_en) <= 6000),
  position smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS property_appliances_property_idx ON property_appliances(property_id, position);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_appliances TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_appliances TO service_role;
REVOKE ALL ON public.property_appliances FROM anon;
ALTER TABLE property_appliances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "property_appliances_owner_all" ON property_appliances;
CREATE POLICY "property_appliances_owner_all" ON property_appliances FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND property_id IN (SELECT id FROM properties WHERE tenant_id = property_appliances.tenant_id)
);
