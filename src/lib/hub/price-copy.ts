/** Чиста логика за копиране на цени между имоти и на сезони в следващата година. */
import { z } from 'zod'
import { overlapsExisting } from './season-body'

export const MIN_PERCENT = -50
export const MAX_PERCENT = 100

/** Цена с процентна промяна, закръглена до цент. */
export function scaleMoney(value: number, percent: number): number {
  return Math.round(value * (1 + percent / 100) * 100) / 100
}

const asText = (n: number | null | undefined, percent: number): string =>
  n == null ? '' : String(scaleMoney(n, percent))

export interface CopySource {
  nightlyRate: number | null
  weekendRate: number | null
  cleaningFee: number | null
  seasonRates: { seasonId: string; nightlyRate: number; weekendRate: number | null }[]
}

export interface PriceDraftPatch {
  nightlyRate: string
  weekendRate: string
  cleaningFee: string
  rates: Record<string, { nightly: string; weekend: string }>
}

/**
 * Стойности за формата с цени, взети от друг имот. Нощната и уикенд цената (основни и по сезон)
 * се променят с процента. Таксата за почистване се копира без промяна, а за куче не се пипа.
 * Сезон без цена в източника остава празен.
 */
export function copyPriceDraft(source: CopySource, seasons: { id: string }[], percent: number): PriceDraftPatch {
  const rates: PriceDraftPatch['rates'] = {}
  for (const s of seasons) {
    const r = source.seasonRates.find(x => x.seasonId === s.id)
    rates[s.id] = { nightly: asText(r?.nightlyRate, percent), weekend: asText(r?.weekendRate, percent) }
  }
  return {
    nightlyRate: asText(source.nightlyRate, percent),
    weekendRate: asText(source.weekendRate, percent),
    cleaningFee: source.cleaningFee == null ? '' : String(source.cleaningFee),
    rates,
  }
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

/** Същата дата след N години; 29 февруари става 28, ако годината не е високосна. */
export function shiftYear(day: string, years: number): string {
  const y = Number(day.slice(0, 4)) + years
  let md = day.slice(5)
  if (md === '02-29' && !isLeap(y)) md = '02-28'
  return `${String(y).padStart(4, '0')}-${md}`
}

export interface SeasonLike { id: string; name: string; startDate: string; endDate: string; extra?: { startDate: string; endDate: string }[] }
export interface SeasonCopyPlan {
  create: { sourceId: string; name: string; startDate: string; endDate: string; extra: { startDate: string; endDate: string }[] }[]
  skipped: { name: string; reason: string }[]
}

/** Сезоните, започващи през fromYear, се пренасят с една година напред; застъпващите се с налични се пропускат. */
export function planSeasonCopy(seasons: SeasonLike[], fromYear: number): SeasonCopyPlan {
  const plan: SeasonCopyPlan = { create: [], skipped: [] }
  const taken: { startDate: string; endDate: string; name: string }[] = seasons.flatMap(s =>
    [{ startDate: s.startDate, endDate: s.endDate }, ...(s.extra ?? [])].map(p => ({ startDate: p.startDate, endDate: p.endDate, name: s.name })))
  for (const s of seasons.filter(x => Number(x.startDate.slice(0, 4)) === fromYear)) {
    const next = {
      name: s.name, startDate: shiftYear(s.startDate, 1), endDate: shiftYear(s.endDate, 1),
      extra: (s.extra ?? []).map(p => ({ startDate: shiftYear(p.startDate, 1), endDate: shiftYear(p.endDate, 1) })),
    }
    const ranges = [{ startDate: next.startDate, endDate: next.endDate }, ...next.extra]
    let clash: { name: string } | null = null
    for (const r of ranges) { clash = overlapsExisting(r, taken); if (clash) break }
    if (clash) { plan.skipped.push({ name: s.name, reason: `застъпва се със „${clash.name}“` }); continue }
    plan.create.push({ sourceId: s.id, ...next })
    for (const r of ranges) taken.push({ ...r, name: s.name })
  }
  return plan
}

const copyYearSchema = z.object({
  fromYear: z.number().int().min(2020).max(2100),
  percent: z.number().finite().min(MIN_PERCENT).max(MAX_PERCENT).default(0),
})
export type CopyYearBody = z.infer<typeof copyYearSchema>

export function parseCopyYearBody(body: unknown): { ok: true; value: CopyYearBody } | { ok: false; error: string } {
  const parsed = copyYearSchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  return { ok: true, value: parsed.data }
}
