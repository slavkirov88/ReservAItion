import { eachDay, nightsBetween } from './dates'
import { suggestTotalDetailed, type PricingSeason, type SeasonRate, type SuggestedTotal } from './pricing'
import type { OccupancyItem, Source } from './types'

export const ALMOST_FREE_MAX_BLOCKED_NIGHTS = 2

export interface AvailabilityProperty {
  id: string
  name: string
  city: string | null
  building: string | null
  capacityGuests: number | null
  nightlyRate: number | null
  weekendRate: number | null
  cleaningFee: number | null
  minStay: number | null
  /** Цени на имота по сезон (ключ: id на сезона) */
  seasonRates?: Record<string, SeasonRate>
}

export interface AvailabilityInput {
  /** YYYY-MM-DD, пристигане */
  from: string
  /** YYYY-MM-DD, напускане (изключителен) */
  to: string
  guests?: number
  city?: string
  building?: string
  properties: AvailabilityProperty[]
  /** Общ календар на сезоните на наемателя (по избор) */
  seasons?: PricingSeason[]
  occupancy: Record<string, OccupancyItem[]>
}

/** Само източникът, никога имена на гости. */
export interface BlockingInterval { start: string; end: string; source: Source }

export interface AvailabilityResult {
  propertyId: string
  name: string
  city: string | null
  building: string | null
  capacityGuests: number | null
  capacityUnknown: boolean
  quote: SuggestedTotal | null
  /** true, ако за някоя нощ няма цена (quote е null) */
  quoteMissing: boolean
  /** Брой нощи без цена */
  missingNights: number
  minStayWarning: boolean
  /** Само за almostFree */
  blockedBy: BlockingInterval[]
  /** Само за almostFree: свободните нощи (датата на нощта) */
  freeNights: string[]
}

export interface AvailabilityOutput { free: AvailabilityResult[]; almostFree: AvailabilityResult[] }

const norm = (s: string | null | undefined): string => (s ?? '').trim().toLocaleLowerCase('bg')
const cmp = (a: string | null, b: string | null): number => (a ?? '').localeCompare(b ?? '', 'bg')

export function findAvailability(input: AvailabilityInput): AvailabilityOutput {
  const { from, to } = input
  const out: AvailabilityOutput = { free: [], almostFree: [] }
  if (!(from < to)) return out

  const nights = nightsBetween(from, to)
  const city = norm(input.city)
  const building = norm(input.building)
  const days = eachDay(from, to)

  for (const p of input.properties) {
    if (city && norm(p.city) !== city) continue
    if (building && norm(p.building) !== building) continue
    if (input.guests != null && p.capacityGuests != null && p.capacityGuests < input.guests) continue

    const blocking = (input.occupancy[p.id] ?? []).filter(i => i.start < to && i.end > from)
    const blockedDays = days.filter(d => blocking.some(i => i.start <= d && i.end > d))
    const freeNights = days.filter(d => !blockedDays.includes(d))
    const isFree = blocking.length === 0
    const isAlmost = !isFree && blockedDays.length <= ALMOST_FREE_MAX_BLOCKED_NIGHTS && freeNights.length > 0
    if (!isFree && !isAlmost) continue

    const priced = suggestTotalDetailed({
      nightlyRate: p.nightlyRate, weekendRate: p.weekendRate, cleaningFee: p.cleaningFee,
      checkIn: from, checkOut: to, seasons: input.seasons, seasonRates: p.seasonRates,
    })
    let quote: SuggestedTotal | null = null
    if (priced.ok) {
      const { ok: _ok, lines: _lines, ...rest } = priced
      quote = rest
    }
    const result: AvailabilityResult = {
      propertyId: p.id, name: p.name, city: p.city, building: p.building,
      capacityGuests: p.capacityGuests, capacityUnknown: p.capacityGuests == null,
      quote,
      quoteMissing: !priced.ok && priced.reason === 'missing',
      missingNights: priced.ok ? 0 : priced.missingNights,
      minStayWarning: p.minStay != null && nights < p.minStay,
      blockedBy: isFree ? [] : blocking.map(i => ({ start: i.start, end: i.end, source: i.source })),
      freeNights: isFree ? [] : freeNights,
    }
    ;(isFree ? out.free : out.almostFree).push(result)
  }

  const sort = (a: AvailabilityResult, b: AvailabilityResult) =>
    cmp(a.city, b.city) || cmp(a.building, b.building) || cmp(a.name, b.name)
  out.free.sort(sort)
  out.almostFree.sort(sort)
  return out
}
