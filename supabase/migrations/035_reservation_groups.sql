-- 035_reservation_groups.sql: групова резервация (няколко апартамента, един платец, един линк) + код за плащане на имота.
-- Идемпотентна. RLS по шаблона на 029. Публичният линк /p/[token] чете през service_role.

ALTER TABLE properties ADD COLUMN IF NOT EXISTS payment_code text;
DO $$ BEGIN
  ALTER TABLE properties ADD CONSTRAINT properties_payment_code_len CHECK (payment_code IS NULL OR char_length(payment_code) <= 40);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS reservation_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token text NOT NULL CHECK (char_length(token) >= 32),
  guest_name text NOT NULL DEFAULT '' CHECK (char_length(guest_name) <= 200),
  deposit_amount numeric(10,2) CHECK (deposit_amount IS NULL OR deposit_amount >= 0),
  deposit_account text NOT NULL DEFAULT 'main' CHECK (deposit_account IN ('main', 'alt')),
  payment_code text NOT NULL DEFAULT '' CHECK (char_length(payment_code) <= 120),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS reservation_groups_token_idx ON reservation_groups(token);

ALTER TABLE reservations ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES reservation_groups(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS reservations_group_idx ON reservations(group_id) WHERE group_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservation_groups TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservation_groups TO service_role;
REVOKE ALL ON public.reservation_groups FROM anon;
ALTER TABLE reservation_groups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "reservation_groups_owner_all" ON reservation_groups;
CREATE POLICY "reservation_groups_owner_all" ON reservation_groups FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
);
