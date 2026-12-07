import { fromMs, toMs } from './dates'
import type { GuestPrep, OccupancyItem } from './types'

export type JobKind = 'turnover' | 'midstay' | 'extra'

const TITLES: Record<JobKind, string> = {
  turnover: 'Смяна',
  midstay: 'Междинно почистване',
  extra: 'Допълнително почистване',
}

export function jobTitle(kind: JobKind): string {
  return TITLES[kind]
}

export function prepText(p: GuestPrep | null): string {
  if (!p) return ''
  if (!p.known) return 'Брой гости: непознат, питай' + (p.note ? ` · ${p.note}` : '')
  const a = p.adults ?? 0
  const parts = [`${a} ${a === 1 ? 'възрастен' : 'възрастни'}`]
  if (p.children) parts.push(`${p.children} ${p.children === 1 ? 'дете' : 'деца'}`)
  if (p.cot) parts.push('кошара')
  if (p.extraTowels) parts.push(`+${p.extraTowels} ${p.extraTowels === 1 ? 'кърпа' : 'кърпи'}`)
  if (p.extraSheets) parts.push(`+${p.extraSheets} ${p.extraSheets === 1 ? 'комплект' : 'комплекта'} чаршафи`)
  if (p.note) parts.push(p.note)
  return parts.join(' · ')
}

/** Собственикът вижда само дати. Умишлено не копираме label (имена на гости). */
export function ownerRows(items: OccupancyItem[]): { start: string; end: string }[] {
  return items.map(i => ({ start: i.start, end: i.end }))
}

/** Токенът е 32 случайни байта в hex; всичко друго е 404 преди достъп до базата. */
export function isValidToken(token: string): boolean {
  return /^[a-f0-9]{64}$/.test(token)
}

/** Връща валидна календарна дата YYYY-MM-DD или null. */
export function parseWeek(week: string | undefined): string | null {
  if (!week || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return null
  return fromMs(toMs(week)) === week ? week : null
}
