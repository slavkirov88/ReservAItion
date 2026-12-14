-- Междинно почистване: гостът или домакинът може да откаже конкретно междинно или да го премести.
-- Ключ = планираната дата, стойност = нова дата или null (отказано).
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS midstay_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE external_blocks ADD COLUMN IF NOT EXISTS midstay_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;
