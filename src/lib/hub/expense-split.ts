import { z } from 'zod'
import { EXPENSE_CATEGORIES } from './finance'
import { isRealDate } from './expense-body'
import { isUuid } from './ids'
import { money } from './money'

/** Равни части в центове; остатъкът се раздава по 1 цент на първите. Сборът е точно totalCents. */
export function splitEqualCents(totalCents: number, n: number): number[] {
  if (!Number.isInteger(totalCents) || !Number.isInteger(n) || n <= 0 || totalCents <= 0) return []
  const base = Math.floor(totalCents / n)
  const rem = totalCents - base * n
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0))
}

const schema = z.object({
  propertyIds: z.array(z.string().refine(isUuid, 'Невалиден идентификатор')).min(1).max(50)
    .refine(a => new Set(a.map(s => s.toLowerCase())).size === a.length, 'Повтарящи се имоти'),
  date: z.string().refine(isRealDate, 'Невалидна дата'),
  category: z.enum(EXPENSE_CATEGORIES),
  totalAmount: money.refine(n => n > 0, 'Сумата трябва да е над 0'),
  note: z.string().max(500).default(''),
})

export type SplitExpenseBody = z.infer<typeof schema>

export function parseSplitExpenseBody(body: unknown): { ok: true; value: SplitExpenseBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  return { ok: true, value: parsed.data }
}

/** Бележка на ред: "<бележка> · разпределено от общо X,XX € между N имота" (до 500 знака). */
export function splitNote(note: string, totalCents: number, n: number): string {
  const tail = `разпределено от общо ${(totalCents / 100).toFixed(2).replace('.', ',')} € между ${n} ${n === 1 ? 'имот' : 'имота'}`
  const full = note.trim() ? `${note.trim()} · ${tail}` : tail
  return full.slice(0, 500)
}
