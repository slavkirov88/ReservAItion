-- 013_property_hub.sql: календарен хъб за имоти
-- Нови таблици: properties, channel_links, external_blocks, cleaning_tasks, hub_links, hub_alerts.
-- Разширява reservations (статус 'hold', полета за чистачка) и blocked_dates (property_id).

CREATE TABLE IF NOT EXISTS properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  group_label text,
  capacity integer,
  default_checkin_time text NOT NULL DEFAULT '14:00',
  default_checkout_time text NOT NULL DEFAULT '11:00',
  ical_key text NOT NULL UNIQUE
    DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS properties_tenant_idx ON properties(tenant_id);

CREATE TABLE IF NOT EXISTS channel_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('booking', 'airbnb')),
  url text NOT NULL,
  last_synced_at timestamptz,
  last_ok_at timestamptz,
  fail_count integer NOT NULL DEFAULT 0,
  last_error text,
  UNIQUE (property_id, channel)
);

CREATE TABLE IF NOT EXISTS external_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('booking', 'airbnb')),
  uid text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  removed_at timestamptz,
  guest_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz DEFAULT now(),
  UNIQUE (property_id, channel, uid)
);
CREATE INDEX IF NOT EXISTS external_blocks_prop_idx ON external_blocks(property_id, start_date);

CREATE TABLE IF NOT EXISTS cleaning_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  task_date date NOT NULL,
  task_time text,
  note text NOT NULL DEFAULT '',
  reservation_id uuid REFERENCES reservations(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cleaning_tasks_prop_idx ON cleaning_tasks(property_id, task_date);

CREATE TABLE IF NOT EXISTS hub_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE
    DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  kind text NOT NULL CHECK (kind IN ('cleaner', 'owner')),
  label text NOT NULL DEFAULT '',
  property_ids uuid[] NOT NULL DEFAULT '{}',
  group_label text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hub_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (tenant_id, alert_key)
);

-- reservations: статус hold + полета за чистачка и задържане
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES properties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hold_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS hold_reminder_stage integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS extra_towels integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extra_sheets integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cleaner_note text;
CREATE INDEX IF NOT EXISTS reservations_property_idx ON reservations(property_id, check_in_date);

ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_status_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_status_check
  CHECK (status IN ('inquiry', 'confirmed', 'cancelled', 'pending_payment', 'no_show', 'completed', 'hold'));

-- blocked_dates: затваряне по имот
ALTER TABLE blocked_dates
  ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES properties(id) ON DELETE CASCADE;

-- Задържане без срок е забранено (cron-ът би го освободил тихо или никога)
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_hold_needs_expiry;
ALTER TABLE reservations ADD CONSTRAINT reservations_hold_needs_expiry
  CHECK (status <> 'hold' OR hold_expires_at IS NOT NULL);

-- Grants + RLS (виж supabase/TEMPLATE-new-table.sql). Без anon.
-- plain_tables: само tenant_id; property_tables: още и property_id трябва да е от същия наемател.
DO $$
DECLARE
  t text;
  plain_tables text[] := ARRAY['properties','hub_links','hub_alerts'];
  property_tables text[] := ARRAY['channel_links','external_blocks','cleaning_tasks'];
BEGIN
  FOREACH t IN ARRAY plain_tables || property_tables
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
    -- Supabase дава права на anon по подразбиране; тези таблици не са публични.
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "%1$s_owner_all" ON %1$I', t);
  END LOOP;

  FOREACH t IN ARRAY plain_tables
  LOOP
    EXECUTE format($p$CREATE POLICY "%1$s_owner_all" ON %1$I FOR ALL USING (
      tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
    )$p$, t);
  END LOOP;

  FOREACH t IN ARRAY property_tables
  LOOP
    EXECUTE format($p$CREATE POLICY "%1$s_owner_all" ON %1$I FOR ALL USING (
      tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
    ) WITH CHECK (
      tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
      AND property_id IN (SELECT id FROM properties WHERE tenant_id = %1$I.tenant_id)
    )$p$, t);
  END LOOP;
END $$;
