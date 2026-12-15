import { z } from 'zod'
import { fromMs, toMs } from './dates'

function isRealDate(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = toMs(day)
  return Number.isFinite(ms) && fromMs(ms) === day
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate, 'Невалидна дата')

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  startDate: day,
  endDate: day,
})

export type SeasonBody = z.infer<typeof schema>

export function parseSeasonBody(body: unknown): { ok: true; value: SeasonBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  if (parsed.data.endDate < parsed.data.startDate) return { ok: false, error: 'Краят не може да е преди началото' }
  return { ok: true, value: parsed.data }
}

const periodSchema = z.object({ startDate: day, endDate: day })
export type PeriodBody = z.infer<typeof periodSchema>

export function parsePeriodBody(body: unknown): { ok: true; value: PeriodBody } | { ok: false; error: string } {
  const parsed = periodSchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  if (parsed.data.endDate < parsed.data.startDate) return { ok: false, error: 'Краят не може да е преди началото' }
  return { ok: true, value: parsed.data }
}

export interface SeasonRange { startDate: string; endDate: string }

/** Включителни диапазони: връща първия застъпващ се сезон или null. */
export function overlapsExisting<T extends SeasonRange>(
  candidate: SeasonRange,
  existing: T[],
): T | null {
  return existing.find(s => candidate.startDate <= s.endDate && s.startDate <= candidate.endDate) ?? null
}
