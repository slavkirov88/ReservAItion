-- 021_esti_registration.sql: ЕСТИ регистрация на гостите през страницата за госта
-- Идемпотентна. Нова таблица esti_guests (RLS по шаблона на 013/018, без anon).

-- Имот: включена ли е ЕСТИ и какво се пише за етаж и стая във файла
ALTER TABLE properties ADD COLUMN IF NOT EXISTS esti_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS esti_floor text;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS esti_room text;
ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_esti_text_check;
ALTER TABLE properties ADD CONSTRAINT properties_esti_text_check
  CHECK ((esti_floor IS NULL OR char_length(esti_floor) <= 10) AND (esti_room IS NULL OR char_length(esti_room) <= 10));

-- Линк за госта и за резервациите от Booking и Airbnb
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS guest_token text;
ALTER TABLE external_blocks DROP CONSTRAINT IF EXISTS external_blocks_guest_token_len_check;
ALTER TABLE external_blocks ADD CONSTRAINT external_blocks_guest_token_len_check
  CHECK (guest_token IS NULL OR char_length(guest_token) >= 32);
CREATE UNIQUE INDEX IF NOT EXISTS external_blocks_guest_token_idx ON external_blocks(guest_token) WHERE guest_token IS NOT NULL;

-- Кога гостът е изпратил регистрацията и кога Slav е отключил без нея
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS esti_submitted_at timestamptz;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS esti_unlocked_at timestamptz;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS esti_submitted_at timestamptz;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS esti_unlocked_at timestamptz;

-- По един ред на човек
CREATE TABLE IF NOT EXISTS esti_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  reservation_id uuid REFERENCES reservations(id) ON DELETE CASCADE,
  external_block_id uuid REFERENCES external_blocks(id) ON DELETE CASCADE,
  position smallint NOT NULL DEFAULT 0,
  first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 150),
  last_name text NOT NULL CHECK (char_length(last_name) BETWEEN 1 AND 150),
  birth_date date NOT NULL,
  sex text NOT NULL CHECK (sex IN ('M', 'F')),
  citizenship text NOT NULL CHECK (citizenship ~ '^[A-Z]{2}$'),
  doc_type text CHECK (doc_type IS NULL OR doc_type IN ('passport', 'id_card')),
  doc_number text CHECK (doc_number IS NULL OR char_length(doc_number) BETWEEN 1 AND 20),
  exported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT esti_guests_one_stay CHECK (num_nonnulls(reservation_id, external_block_id) = 1),
  CONSTRAINT esti_guests_foreign_doc CHECK (citizenship = 'BG' OR (doc_type IS NOT NULL AND doc_number IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS esti_guests_reservation_idx ON esti_guests(reservation_id) WHERE reservation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS esti_guests_block_idx ON esti_guests(external_block_id) WHERE external_block_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS esti_guests_pending_idx ON esti_guests(tenant_id) WHERE exported_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.esti_guests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.esti_guests TO service_role;
REVOKE ALL ON public.esti_guests FROM anon;
ALTER TABLE esti_guests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "esti_guests_owner_all" ON esti_guests;
CREATE POLICY "esti_guests_owner_all" ON esti_guests FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND property_id IN (SELECT id FROM properties WHERE tenant_id = esti_guests.tenant_id)
);
