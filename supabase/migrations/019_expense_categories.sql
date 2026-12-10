-- 019_expense_categories.sql: нови категории разходи за отчета към собственика
-- Паркинг, Такса нощувки, Реклама, Тур. данък, Пране. Комисионната на Booking се смята в кода и не е категория тук.
ALTER TABLE property_expenses DROP CONSTRAINT IF EXISTS property_expenses_category_check;
ALTER TABLE property_expenses ADD CONSTRAINT property_expenses_category_check
  CHECK (category IN ('parking', 'nightly_fee', 'advertising', 'electricity', 'tourist_tax', 'cleaning', 'laundry', 'supplies',
                      'water', 'internet', 'repair', 'fees', 'other'));
