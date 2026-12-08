import { bookingSyncHint } from './booking-sync'

const AT = new Date('2026-12-08T10:00:00Z') // 12:00 в София (зима, UTC+2)
const at = (min: number) => new Date(AT.getTime() + min * 60_000)

describe('bookingSyncHint', () => {
  it('is pending right after creation with the full window left', () => {
    const h = bookingSyncHint({ kind: 'created', at: AT, now: AT })
    expect(h.pending).toBe(true)
    expect(h.minutesLeft).toBe(60)
    expect(h.label).toContain('Booking още може да продава тези дати')
    expect(h.label).toContain('Refresh connection')
    expect(h.label).toContain('~13:00')
  })
  it('is pending at 59 minutes with 1 minute left', () => {
    const h = bookingSyncHint({ kind: 'created', at: AT, now: at(59) })
    expect(h.pending).toBe(true)
    expect(h.minutesLeft).toBe(1)
  })
  it('is not pending at exactly 60 and at 61 minutes', () => {
    for (const m of [60, 61]) {
      const h = bookingSyncHint({ kind: 'created', at: AT, now: at(m) })
      expect(h.pending).toBe(false)
      expect(h.minutesLeft).toBe(0)
      expect(h.label).toContain('Refresh connection')
    }
  })
  it('rounds partial minutes up', () => {
    expect(bookingSyncHint({ kind: 'created', at: AT, now: new Date(AT.getTime() + 30_000) }).minutesLeft).toBe(60)
    expect(bookingSyncHint({ kind: 'created', at: AT, now: new Date(AT.getTime() + 90_000) }).minutesLeft).toBe(59)
  })
  it('accepts ISO strings and clamps a future timestamp', () => {
    const h = bookingSyncHint({ kind: 'created', at: AT.toISOString(), now: at(-5) })
    expect(h.pending).toBe(true)
    expect(h.minutesLeft).toBe(60)
  })
  it('respects a custom window', () => {
    const h = bookingSyncHint({ kind: 'created', at: AT, now: at(20), windowMinutes: 30 })
    expect(h.minutesLeft).toBe(10)
    expect(h.label).toContain('~12:30')
  })
  it('handles an invalid date without throwing', () => {
    const h = bookingSyncHint({ kind: 'created', at: 'не е дата', now: AT })
    expect(h.pending).toBe(false)
    expect(h.minutesLeft).toBe(0)
    expect(h.label).toContain('Refresh connection')
  })
  it('uses cancelled wording about freeing the dates', () => {
    const h = bookingSyncHint({ kind: 'cancelled', at: AT, now: at(10) })
    expect(h.pending).toBe(true)
    expect(h.minutesLeft).toBe(50)
    expect(h.label).toContain('Booking още може да показва тези дати като заети')
    expect(h.label).toContain('Refresh connection')
    expect(h.label).not.toContain('да продава')
  })
  it('formats the deadline in Sofia time across summer time', () => {
    const summer = new Date('2026-07-08T10:00:00Z') // 13:00 в София (UTC+3)
    expect(bookingSyncHint({ kind: 'created', at: summer, now: summer }).label).toContain('~14:00')
  })
})
