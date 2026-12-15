/** Чиста логика: сезон с няколко периода. Първият период е в самия сезон, допълнителните са в `extra`. */
import type { PricingSeason, StayPromo } from './pricing'

export interface SeasonPeriod { id: string; startDate: string; endDate: string }
export interface SeasonWithPeriods { id: string; name: string; startDate: string; endDate: string; extra?: SeasonPeriod[]; promos?: StayPromo[] }
export interface NamedRange { name: string; startDate: string; endDate: string }

/** Всички периоди на сезона, първият най-напред. */
export function seasonPeriods(s: SeasonWithPeriods): { startDate: string; endDate: string }[] {
  return [{ startDate: s.startDate, endDate: s.endDate }, ...(s.extra ?? []).map(p => ({ startDate: p.startDate, endDate: p.endDate }))]
}

/** За цените: всеки период е отделен запис със същия id, така търсенето по ден работи без промяна. */
export function toPricingSeasons(s: SeasonWithPeriods): PricingSeason[] {
  return seasonPeriods(s).map(p => ({ id: s.id, name: s.name, start: p.startDate, end: p.endDate, promos: s.promos ?? [] }))
}

/** Всички диапазони на всички сезони, с име - за проверка за застъпване. */
export function allRanges(seasons: SeasonWithPeriods[]): NamedRange[] {
  return seasons.flatMap(s => seasonPeriods(s).map(p => ({ name: s.name, ...p })))
}
