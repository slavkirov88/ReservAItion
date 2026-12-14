-- 030_crm_owners.sql: CRM етап 5. Собственици (лийдове по етапи), договори, връзка имот -> собственик.
-- Идемпотентна. RLS по шаблона на 024. Ползва crm_normalize_phone от 029.

CREATE TABLE IF NOT EXISTS owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 200),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40),
  phone_norm text,
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 200),
  company text NOT NULL DEFAULT '' CHECK (char_length(company) <= 200),
  eik text NOT NULL DEFAULT '' CHECK (char_length(eik) <= 20),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'to_call', 'will_sign', 'signed', 'declined', 'no_fit')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'site', 'meta', 'excel', 'other')),
  property_type text NOT NULL DEFAULT '' CHECK (char_length(property_type) <= 200),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 200),
  properties_count smallint,
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  stage_changed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- NULL phone_norm не се смята за дубликат (редове без телефон от Excel се проверяват на ръка).
CREATE UNIQUE INDEX IF NOT EXISTS owners_tenant_phone_uq ON owners(tenant_id, phone_norm);
CREATE INDEX IF NOT EXISTS owners_tenant_stage_idx ON owners(tenant_id, stage);

CREATE TABLE IF NOT EXISTS owner_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('summer', 'winter', 'other')),
  date_from date,
  date_to date,
  file_path text NOT NULL DEFAULT '' CHECK (char_length(file_path) <= 500),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS owner_contracts_owner_idx ON owner_contracts(owner_id);

ALTER TABLE properties ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES owners(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS properties_owner_idx ON properties(owner_id) WHERE owner_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.owners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.owners TO service_role;
REVOKE ALL ON public.owners FROM anon;
ALTER TABLE owners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "owners_owner_all" ON owners;
CREATE POLICY "owners_owner_all" ON owners FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.owner_contracts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.owner_contracts TO service_role;
REVOKE ALL ON public.owner_contracts FROM anon;
ALTER TABLE owner_contracts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "owner_contracts_owner_all" ON owner_contracts;
CREATE POLICY "owner_contracts_owner_all" ON owner_contracts FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND owner_id IN (SELECT id FROM owners WHERE tenant_id = owner_contracts.tenant_id)
);
