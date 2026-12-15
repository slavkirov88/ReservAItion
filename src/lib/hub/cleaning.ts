import { addDays } from './dates'
import { midstayDates, type MidstayOverrides } from './midstay'
import type { GuestPrep } from './types'

export interface StayInput {
  id: string
  propertyId: string
  start: string
  end: string
  source: 'direct' | 'booking' | 'airbnb'
  label: string
  prep: GuestPrep
  /** отказани или преместени междинни почиствания (по планирана дата) */
  midstayOverrides?: MidstayOverrides
  /** гостът е натиснал "Напуснахме стаята" */
  leftAt?: string | null
  /** чистачката е натиснала "Изчистено" */
  cleanedAt?: string | null
}
export interface ManualTaskInput {
  id: string
  propertyId: string
  date: string
  time: string | null
  note: string
}
export type JobKind = 'turnover' | 'midstay' | 'extra'
export interface CleaningJob {
  date: string
  propertyId: string
  kind: JobKind
  time: string | null
  note: string
  sameDayArrival: boolean
  /** за кого се чисти: гостите на следващото пристигане (turnover) или тези в имота (midstay) */
  prep: GuestPrep | null
  prepFor: 'arrival' | 'inhouse' | null
  prepDate: string | null
  stayId: string | null
  /** само за смяна: гостите казаха, че са излезли */
  left: boolean
  /** само за смяна: кога е изчистено (ISO) */
  cleanedAt: string | null
}

export function buildCleaningSchedule(
  stays: StayInput[], manual: ManualTaskInput[], from: string, to: string,
): CleaningJob[] {
  const inRange = (d: string) => d >= from && d < to
  const jobs: CleaningJob[] = []
  const byProp = new Map<string, StayInput[]>()
  for (const s of [...stays].sort((a, b) => a.start.localeCompare(b.start))) {
    byProp.set(s.propertyId, [...(byProp.get(s.propertyId) ?? []), s])
  }

  for (const s of stays) {
    if (inRange(s.end)) {
      const next = (byProp.get(s.propertyId) ?? []).find(x => x.id !== s.id && x.start >= s.end)
      jobs.push({
        date: s.end, propertyId: s.propertyId, kind: 'turnover', time: null, note: '',
        sameDayArrival: next?.start === s.end,
        prep: next?.prep ?? null, prepFor: next ? 'arrival' : null, prepDate: next?.start ?? null, stayId: s.id, left: !!s.leftAt, cleanedAt: s.cleanedAt ?? null,
      })
    }
    // Междинно: ден 1 = пристигане, първо на ден 4, после през 4 дни, само за престой над 4 нощи;
    // отказаните се махат, преместените са на новата дата (виж midstay.ts)
    for (const d of midstayDates(s.start, s.end, s.midstayOverrides ?? {})) {
      if (!inRange(d)) continue
      jobs.push({
        date: d, propertyId: s.propertyId, kind: 'midstay', time: null, note: 'междинно почистване',
        sameDayArrival: false, prep: s.prep, prepFor: 'inhouse', prepDate: null, stayId: s.id, left: false, cleanedAt: null,
      })
    }
  }

  for (const t of manual) {
    if (!inRange(t.date)) continue
    jobs.push({
      date: t.date, propertyId: t.propertyId, kind: 'extra', time: t.time, note: t.note,
      sameDayArrival: false, prep: null, prepFor: null, prepDate: null, stayId: null, left: false, cleanedAt: null,
    })
  }

  return jobs.sort((a, b) =>
    a.date.localeCompare(b.date)
    || (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
    || a.propertyId.localeCompare(b.propertyId)
    || a.kind.localeCompare(b.kind))
}
