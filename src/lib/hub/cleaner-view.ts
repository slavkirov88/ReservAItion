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

/** Голям етикет за чистачката: цветът помага, но текстът се чете и без него. */
const BADGES: Record<JobKind, { label: string; tone: 'red' | 'blue' | 'gray' }> = {
  turnover: { label: 'СМЯНА НА ГОСТИ', tone: 'red' },
  midstay: { label: 'МЕЖДИННО', tone: 'blue' },
  extra: { label: 'ДОПЪЛНИТЕЛНО', tone: 'gray' },
}
export function jobBadge(kind: JobKind): { label: string; tone: 'red' | 'blue' | 'gray' } {
  return BADGES[kind]
}

/** Какво се прави, написано от Слав. За допълнителните почиствания инструкцията е в бележката им. */
const INSTRUCTIONS: Record<JobKind, string[]> = {
  turnover: ['Гостите са напуснали. Пълно почистване.'],
  midstay: [
    'Гостите са в имота. Само тези 4 неща:',
    '1. Смени чаршафите и хавлиите.',
    '2. Изхвърли боклука.',
    '3. Прахосмукачка.',
    '4. Пране (стирка).',
    'Ако тоалетната е много мръсна: малко белина или доместос, само в краен случай.',
    'Прати снимка преди и след.',
  ],
  extra: [],
}
export function jobInstructions(kind: JobKind): string[] {
  return INSTRUCTIONS[kind]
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

/**
 * Състояние на смяната за днес: гостите натиснаха "Напуснахме стаята" (свободно) или още не са (чакай).
 * За другите дни и видове почиствания няма състояние.
 */
export function turnoverState(job: { kind: JobKind; date: string; left: boolean }, today: string): 'free' | 'waiting' | null {
  if (job.kind !== 'turnover' || job.date !== today) return null
  return job.left ? 'free' : 'waiting'
}

export interface PropInfo { name: string; city: string }
export interface CityGroup<T> { city: string; jobs: T[] }

/**
 * Работата за един ден по градове (азбучно, "без град" накрая), вътре по час и име на имота.
 * Така фирмата за почистване планира маршрута си.
 */
export function groupJobsByCity<T extends { propertyId: string; time: string | null }>(jobs: T[], props: Map<string, PropInfo>): CityGroup<T>[] {
  const by = new Map<string, T[]>()
  for (const j of jobs) {
    const city = (props.get(j.propertyId)?.city ?? '').trim()
    by.set(city, [...(by.get(city) ?? []), j])
  }
  const name = (j: T) => props.get(j.propertyId)?.name ?? ''
  return [...by.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'bg')))
    .map(([city, list]) => ({
      city,
      jobs: [...list].sort((x, y) => (x.time ?? '99:99').localeCompare(y.time ?? '99:99') || name(x).localeCompare(name(y), 'bg')),
    }))
}
