import { z } from 'zod'
import { fromMs, toMs } from './dates'
import { EXPENSE_CATEGORIES } from './finance'
import { isUuid } from './ids'
import { money } from './money'

export function isRealDate(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = toMs(day)
  return Number.isFinite(ms) && fromMs(ms) === day
}

const schema = z.object({
  propertyId: z.string().refine(isUuid, 'Невалиден идентификатор'),
  date: z.string().refine(isRealDate, 'Невалидна дата'),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: money.refine(n => n > 0, 'Сумата трябва да е над 0'),
  note: z.string().max(500).default(''),
})

export type ExpenseBody = z.infer<typeof schema>

export function parseExpenseBody(body: unknown): { ok: true; value: ExpenseBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  return { ok: true, value: parsed.data }
}
