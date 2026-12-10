-- 024_area_places.sql: „Наоколо“ - места за целия град или само за един имот
-- Идемпотентна. RLS по шаблона на 018. Снимките са в guest_media (owner_type = 'place').

CREATE TABLE IF NOT EXISTS area_places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  -- нормализиран град (trim + малки букви); празно, ако мястото е само за един имот
  city text CHECK (city IS NULL OR char_length(city) BETWEEN 1 AND 100),
  property_id uuid REFERENCES properties(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('restaurant', 'beach', 'sight', 'shop', 'pharmacy', 'other')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 150),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  name_en text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 300),
  description_en text NOT NULL DEFAULT '' CHECK (char_length(description_en) <= 2000),
  map_url text NOT NULL DEFAULT '' CHECK (map_url = '' OR map_url ~ '^https://\S+$'),
  position smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT area_places_scope CHECK (num_nonnulls(city, property_id) = 1)
);
CREATE INDEX IF NOT EXISTS area_places_city_idx ON area_places(tenant_id, city) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS area_places_property_idx ON area_places(property_id) WHERE property_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.area_places TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.area_places TO service_role;
REVOKE ALL ON public.area_places FROM anon;
ALTER TABLE area_places ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "area_places_owner_all" ON area_places;
CREATE POLICY "area_places_owner_all" ON area_places FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND (property_id IS NULL OR property_id IN (SELECT id FROM properties WHERE tenant_id = area_places.tenant_id))
);
