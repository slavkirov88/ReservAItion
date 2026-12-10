-- 022_guest_media.sql: снимки и клипове за страницата за госта
-- Идемпотентна. Частен bucket (без политики за anon/authenticated: достъпът минава през сървъра
-- с service role и подписани линкове) + таблица guest_media с RLS по шаблона на 018.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('guest-media', 'guest-media', false, 52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS guest_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  owner_type text NOT NULL CHECK (owner_type IN ('property', 'appliance', 'place')),
  owner_id uuid NOT NULL,
  section text CHECK (section IS NULL OR section IN ('arrival', 'entrance', 'parking', 'apartment')),
  kind text NOT NULL CHECK (kind IN ('image', 'video')),
  storage_path text NOT NULL UNIQUE CHECK (char_length(storage_path) BETWEEN 40 AND 200),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 52428800),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 300),
  caption_en text NOT NULL DEFAULT '' CHECK (char_length(caption_en) <= 600),
  position smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT guest_media_property_section CHECK ((owner_type = 'property') = (section IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS guest_media_owner_idx ON guest_media(owner_type, owner_id, position);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_media TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_media TO service_role;
REVOKE ALL ON public.guest_media FROM anon;
ALTER TABLE guest_media ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guest_media_owner_all" ON guest_media;
CREATE POLICY "guest_media_owner_all" ON guest_media FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND storage_path LIKE tenant_id::text || '/%'
);
