-- 018_guest_page.sql: страница за гост - таен токен на резервация и съдържание по имот
-- Идемпотентна. Нова таблица property_guest_pages (RLS по шаблона на 013, без anon).

ALTER TABLE reservations ADD COLUMN IF NOT EXISTS guest_token text;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_guest_token_len_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_guest_token_len_check
  CHECK (guest_token IS NULL OR char_length(guest_token) >= 32);
CREATE UNIQUE INDEX IF NOT EXISTS reservations_guest_token_idx ON reservations(guest_token) WHERE guest_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS property_guest_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_en jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now(),
  UNIQUE (property_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_guest_pages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_guest_pages TO service_role;
REVOKE ALL ON public.property_guest_pages FROM anon;
ALTER TABLE property_guest_pages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "property_guest_pages_owner_all" ON property_guest_pages;
CREATE POLICY "property_guest_pages_owner_all" ON property_guest_pages FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND property_id IN (SELECT id FROM properties WHERE tenant_id = property_guest_pages.tenant_id)
);
