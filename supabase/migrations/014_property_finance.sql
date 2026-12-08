-- 014_property_finance.sql: приходи и разходи по имот
-- Разширява reservations и external_blocks със суми; нова таблица property_expenses.

ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS paid_amount numeric(10,2);
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_paid_amount_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_paid_amount_check
  CHECK (paid_amount IS NULL OR paid_amount >= 0);

ALTER TABLE external_blocks
  ADD COLUMN IF NOT EXISTS total_amount numeric(10,2),
  ADD COLUMN IF NOT EXISTS paid_amount numeric(10,2);
ALTER TABLE external_blocks DROP CONSTRAINT IF EXISTS external_blocks_total_amount_check;
ALTER TABLE external_blocks ADD CONSTRAINT external_blocks_total_amount_check
  CHECK (total_amount IS NULL OR total_amount >= 0);
ALTER TABLE external_blocks DROP CONSTRAINT IF EXISTS external_blocks_paid_amount_check;
ALTER TABLE external_blocks ADD CONSTRAINT external_blocks_paid_amount_check
  CHECK (paid_amount IS NULL OR paid_amount >= 0);

CREATE TABLE IF NOT EXISTS property_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  expense_date date NOT NULL,
  category text NOT NULL
    CHECK (category IN ('cleaning', 'electricity', 'water', 'internet', 'repair', 'supplies', 'fees', 'other')),
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS property_expenses_prop_idx ON property_expenses(property_id, expense_date);

-- Grants + RLS по шаблона от 013 (property таблица). Без anon.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_expenses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.property_expenses TO service_role;
REVOKE ALL ON public.property_expenses FROM anon;
ALTER TABLE property_expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "property_expenses_owner_all" ON property_expenses;
CREATE POLICY "property_expenses_owner_all" ON property_expenses FOR ALL USING (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
) WITH CHECK (
  tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
  AND property_id IN (SELECT id FROM properties WHERE tenant_id = property_expenses.tenant_id)
);
