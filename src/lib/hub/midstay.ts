import { addDays } from './dates'

/**
 * Междинно почистване: ден 1 = пристигане; първо на ден 4, после на всеки 4 дни;
 * само при престой от 5 нощувки нагоре. Гостът (или Слав) може да откаже конкретно междинно
 * или да го премести на друга дата. Промените са по дата, не за целия престой.
 */
export type MidstayOverrides = Record<string, string | null>

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Планираните дати по правилото, без промени. */
export function scheduledMidstays(start: string, end: string): string[] {
  const out: string[] = []
  for (let d = addDays(start, 3); d <= addDays(end, -2); d = addDays(d, 4)) out.push(d)
  return out
}

export function midstayPossible(start: string, end: string): boolean {
  return scheduledMidstays(start, end).length > 0
}

/** Чете jsonb от базата: само валидни ключове и стойности. */
export function parseOverrides(raw: unknown): MidstayOverrides {
  const out: MidstayOverrides = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!DAY.test(k)) continue
    if (v === null) out[k] = null
    else if (typeof v === 'string' && DAY.test(v)) out[k] = v
  }
  return out
}

export interface MidstayItem {
  /** планираната дата по правилото */
  planned: string
  /** кога наистина ще се чисти; null = отказано */
  date: string | null
}

export function midstayItems(start: string, end: string, overrides: MidstayOverrides): MidstayItem[] {
  return scheduledMidstays(start, end).map(planned => {
    if (!(planned in overrides)) return { planned, date: planned }
    const o = overrides[planned]
    return { planned, date: o ?? null }
  })
}

/** Крайните дати за почистване (без отказаните), подредени и без повторения. */
export function midstayDates(start: string, end: string, overrides: MidstayOverrides): string[] {
  const dates = midstayItems(start, end, overrides).map(i => i.date).filter((d): d is string => d != null)
  return [...new Set(dates)].sort()
}

export type MidstayAction = { planned: string; action: 'skip' } | { planned: string; action: 'move'; to: string } | { planned: string; action: 'reset' }
export type MidstayError = 'unknown_date' | 'too_late' | 'bad_target'

/**
 * Прилага промяна. Само планирани дати, поне от утре (чистачката трябва да има срок).
 * Новата дата е вътре в престоя: след пристигането и преди деня на напускане.
 */
export function applyMidstayAction(
  start: string, end: string, overrides: MidstayOverrides, a: MidstayAction, today: string,
): { ok: true; overrides: MidstayOverrides } | { ok: false; error: MidstayError } {
  if (!scheduledMidstays(start, end).includes(a.planned)) return { ok: false, error: 'unknown_date' }
  const current = a.planned in overrides ? overrides[a.planned] : a.planned
  if (current != null && current <= today) return { ok: false, error: 'too_late' }
  if (current == null && a.action !== 'reset' && a.planned <= today) return { ok: false, error: 'too_late' }
  const next = { ...overrides }
  if (a.action === 'skip') next[a.planned] = null
  else if (a.action === 'reset') delete next[a.planned]
  else {
    if (!DAY.test(a.to) || a.to <= today || a.to <= start || a.to >= end) return { ok: false, error: 'bad_target' }
    if (a.to === a.planned) delete next[a.planned]
    else next[a.planned] = a.to
  }
  return { ok: true, overrides: next }
}
