-- Втора банкова сметка за капаро и избор на сметка по имот.
-- Основната сметка остава в bank_iban / bank_name / company_name (за управляваните имоти).
-- Втората (alt_*) е за отделна група имоти (напр. собствените). Всеки имот избира коя.

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS alt_company_name text,
  ADD COLUMN IF NOT EXISTS alt_bank_iban text,
  ADD COLUMN IF NOT EXISTS alt_bank_name text;

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS deposit_account text NOT NULL DEFAULT 'main';

DO $$ BEGIN
  ALTER TABLE properties ADD CONSTRAINT properties_deposit_account_check CHECK (deposit_account IN ('main', 'alt'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
