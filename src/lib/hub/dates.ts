import type { Interval } from './types'

const DAY = 86_400_000

export function toMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}
export function addDays(day: string, n: number): string {
  return fromMs(toMs(day) + n * DAY)
}
export function nightsBetween(start: string, end: string): number {
  return Math.round((toMs(end) - toMs(start)) / DAY)
}
export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}
export function eachDay(start: string, end: string): string[] {
  const out: string[] = []
  for (let d = start; d < end; d = addDays(d, 1)) out.push(d)
  return out
}
export function mondayOf(day: string): string {
  const dow = new Date(toMs(day)).getUTCDay() // 0 = неделя
  return addDays(day, -((dow + 6) % 7))
}
export function todayInSofia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(now)
}

/** Час в София (ЧЧ:ММ) от ISO момент; празно, ако е невалиден. */
export function timeInSofia(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
}
