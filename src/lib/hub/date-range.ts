import { addDays, nightsBetween, toMs } from './dates'

const pad = (n: number) => String(n).padStart(2, '0')

export function ymd(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + (month - 1) + delta
  return { year: Math.floor(idx / 12), month: (((idx % 12) + 12) % 12) + 1 }
}

export function monthRange(year: number, month: number): { from: string; to: string; days: number } {
  const next = addMonths(year, month, 1)
  return { from: ymd(year, month, 1), to: ymd(next.year, next.month, 1), days: daysInMonth(year, month) }
}

/** Седмици (понеделник първо) върху месеца; дните извън месеца са inMonth=false. */
export function monthGrid(year: number, month: number): { weeks: { date: string; inMonth: boolean }[][] } {
  const first = ymd(year, month, 1)
  const dow = new Date(toMs(first)).getUTCDay()
  const lead = (dow + 6) % 7
  const total = Math.ceil((lead + daysInMonth(year, month)) / 7) * 7
  const start = addDays(first, -lead)
  const weeks: { date: string; inMonth: boolean }[][] = []
  for (let i = 0; i < total; i++) {
    if (i % 7 === 0) weeks.push([])
    const date = addDays(start, i)
    weeks[weeks.length - 1].push({ date, inMonth: date.slice(0, 7) === first.slice(0, 7) })
  }
  return { weeks }
}

/** Всички блокирани нощи (начало включително, край изключително). */
export function occupiedNights(items: { start: string; end: string }[]): Set<string> {
  const out = new Set<string>()
  for (const it of items) {
    for (let d = it.start; d < it.end; d = addDays(d, 1)) out.add(d)
  }
  return out
}

export function canArrive(day: string, occupied: Set<string>, today: string): boolean {
  return day >= today && !occupied.has(day)
}

export function canStay(arrival: string, departure: string, occupied: Set<string>): boolean {
  if (departure <= arrival) return false
  for (let d = arrival; d < departure; d = addDays(d, 1)) if (occupied.has(d)) return false
  return true
}

/** Първата заета нощ след настаняването (най-късното напускане е този ден) или null. */
export function firstBlockedAfter(arrival: string, occupied: Set<string>): string | null {
  let max = ''
  for (const d of occupied) if (d > max) max = d
  for (let d = addDays(arrival, 1); d <= max; d = addDays(d, 1)) if (occupied.has(d)) return d
  return null
}

export type Pick = { arrival: string | null; departure: string | null }

export function nextPick(state: Pick, clicked: string, occupied: Set<string>, today: string): Pick {
  const restart = (): Pick => (canArrive(clicked, occupied, today) ? { arrival: clicked, departure: null } : state)
  if (!state.arrival || state.departure) return restart()
  if (clicked > state.arrival && canStay(state.arrival, clicked, occupied)) return { arrival: state.arrival, departure: clicked }
  return restart()
}

export function nightsOf(arrival: string, departure: string): number {
  return arrival && departure ? Math.max(0, nightsBetween(arrival, departure)) : 0
}

export const MONTH_NAMES_BG = [
  'януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември',
]

/** 2027-01-05 -> 05.01.2027 */
export function formatBg(day: string): string {
  return day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : ''
}
