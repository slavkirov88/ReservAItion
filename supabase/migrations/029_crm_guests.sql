-- 029_crm_guests.sql: CRM етап 1. Гости, запитвания, връзка резервация -> гост, backfill.
-- Идемпотентна. RLS по шаблона на 024.

CREATE OR REPLACE FUNCTION crm_normalize_phone(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN d IS NULL OR d = '' THEN NULL
    WHEN d LIKE '359%' THEN CASE WHEN length(d) >= 7 THEN d END
    WHEN d LIKE '0%' AND length(d) = 10 THEN '359' || substr(d, 2)
    WHEN length(d) = 9 AND left(d, 1) IN ('8', '9') THEN '359' || d
    WHEN length(d) >= 7 THEN d
  END
  FROM (SELECT regexp_replace(regexp_replace(coalesce(raw, ''), '\D', '', 'g'), '^00', '') AS d) s
$$;

CREATE TABLE IF NOT EXISTS guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 200),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40),
  phone_norm text,
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 200),
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'reservation', 'site', 'sheet', 'meta', 'other')),
  stage text NOT NULL DEFAULT 'inquiry' CHECK (stage IN ('inquiry', 'accepted', 'booked', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- NULL phone_norm не се смята за дубликат (в Postgres NULL-овете са различни).
CREATE UNIQUE INDEX IF NOT EXISTS guests_tenant_phone_uq ON guests(tenant_id, phone_norm);
CREATE INDEX IF NOT EXISTS guests_tenant_name_idx ON guests(tenant_id, lower(name));

CREATE TABLE IF NOT EXISTS guest_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  received_at timestamptz NOT NULL DEFAULT now(),
  place text NOT NULL DEFAULT '' CHECK (char_length(place) <= 200),
  check_in date,
  check_out date,
  guests_count smallint,
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 4000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'answered', 'accepted', 'declined', 'booked')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'site', 'sheet', 'meta', 'other')),
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS guest_inquiries_ext_uq ON guest_inquiries(tenant_id, external_id);
CREATE INDEX IF NOT EXISTS guest_inquiries_guest_idx ON guest_inquiries(guest_id, received_at DESC);

ALTER TABLE reservations ADD COLUMN IF NOT EXISTS guest_id uuid REFERENCES guests(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS reservations_guest_idx ON reservations(guest_id) WHERE guest_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guests TO service_role;
REVOKE ALL ON public.guests FROM anon;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guests_owner_all" ON guests;
CREATE POLICY "guests_owner_all" ON guests FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_inquiries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_inquiries TO service_role;
REVOKE ALL ON public.guest_inquiries FROM anon;
ALTER TABLE guest_inquiries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guest_inquiries_owner_all" ON guest_inquiries;
CREATE POLICY "guest_inquiries_owner_all" ON guest_inquiries FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND guest_id IN (SELECT id FROM guests WHERE tenant_id = guest_inquiries.tenant_id)
);

-- Backfill: един гост на (наемател, нормализиран телефон). Име и имейл от най-новата резервация.
-- ESTI данните (esti_*) не се копират: те се трият 30 дни след напускане.
INSERT INTO guests (tenant_id, name, phone, email, phone_norm, source, stage)
SELECT DISTINCT ON (r.tenant_id, crm_normalize_phone(r.guest_phone))
  r.tenant_id, coalesce(r.guest_name, ''), coalesce(r.guest_phone, ''), coalesce(r.guest_email, ''),
  crm_normalize_phone(r.guest_phone), 'reservation', 'booked'
FROM reservations r
WHERE crm_normalize_phone(r.guest_phone) IS NOT NULL
ORDER BY r.tenant_id, crm_normalize_phone(r.guest_phone), r.created_at DESC
ON CONFLICT (tenant_id, phone_norm) DO NOTHING;

UPDATE reservations r SET guest_id = g.id
FROM guests g
WHERE r.guest_id IS NULL
  AND g.tenant_id = r.tenant_id
  AND g.phone_norm = crm_normalize_phone(r.guest_phone);
