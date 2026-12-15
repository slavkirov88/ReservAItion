import { z } from 'zod'
import { fromMs, toMs } from './dates'
import { allRanges, type SeasonWithPeriods } from './season-periods'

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

const editSchema = z.object({
  name: z.string().trim().min(1).max(60),
  startDate: day,
  endDate: day,
  periods: z.array(z.object({ id: z.string().uuid(), startDate: day, endDate: day })).max(20).optional(),
})
export type SeasonEdit = z.infer<typeof editSchema>

export function parseSeasonEdit(body: unknown): { ok: true; value: SeasonEdit } | { ok: false; error: string } {
  const parsed = editSchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const all = [parsed.data, ...(parsed.data.periods ?? [])]
  if (all.some(r => r.endDate < r.startDate)) return { ok: false, error: 'Краят не може да е преди началото' }
  return { ok: true, value: parsed.data }
}

const dmyText = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

/** Проверка при промяна на сезон: периодите му не се застъпват помежду си и с други сезони. Връща текст на грешката или null. */
export function seasonEditError(edit: SeasonEdit, id: string, seasons: SeasonWithPeriods[]): string | null {
  const season = seasons.find(s => s.id === id)
  if (!season) return 'Сезонът не е намерен'
  const own = new Set((season.extra ?? []).map(p => p.id))
  if ((edit.periods ?? []).some(p => !own.has(p.id))) return 'Периодът не е намерен'
  const others = allRanges(seasons.filter(s => s.id !== id))
  const mine = [{ startDate: edit.startDate, endDate: edit.endDate }, ...(edit.periods ?? [])]
  for (let i = 0; i < mine.length; i++) {
    const clash = others.find(o => mine[i].startDate <= o.endDate && o.startDate <= mine[i].endDate)
    if (clash) return `Датите се застъпват със сезон „${clash.name}“ (${dmyText(clash.startDate)} - ${dmyText(clash.endDate)})`
    for (let j = i + 1; j < mine.length; j++) {
      if (mine[i].startDate <= mine[j].endDate && mine[j].startDate <= mine[i].endDate) return 'Периодите на сезона се застъпват помежду си'
    }
  }
  return null
}

export interface SeasonRange { startDate: string; endDate: string }

/** Включителни диапазони: връща първия застъпващ се сезон или null. */
export function overlapsExisting<T extends SeasonRange>(
  candidate: SeasonRange,
  existing: T[],
): T | null {
  return existing.find(s => candidate.startDate <= s.endDate && s.startDate <= candidate.endDate) ?? null
}
