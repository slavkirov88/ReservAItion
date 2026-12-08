import { holdCountdown } from './hold-countdown'

const now = new Date('2026-07-01T10:00:00Z')
const at = (ms: number) => new Date(now.getTime() + ms).toISOString()
const H = 3_600_000
const M = 60_000

describe('holdCountdown', () => {
  it('shows hours and minutes left, urgent under 24h', () => {
    expect(holdCountdown(at(5 * H + 7 * M), now)).toEqual({ label: 'Остават 5 ч 7 мин', tone: 'urgent' })
  })
  it('shows only minutes under an hour', () => {
    expect(holdCountdown(at(12 * M), now)).toEqual({ label: 'Остават 12 мин', tone: 'urgent' })
  })
  it('is ok when more than 24h are left', () => {
    expect(holdCountdown(at(30 * H), now)).toEqual({ label: 'Остават 30 ч 0 мин', tone: 'ok' })
  })
  it('is expired at or after the deadline', () => {
    expect(holdCountdown(at(0), now)).toEqual({ label: 'Изтекло', tone: 'expired' })
    expect(holdCountdown(at(-H), now)).toEqual({ label: 'Изтекло', tone: 'expired' })
  })
  it('treats an invalid date as expired', () => {
    expect(holdCountdown('nope', now).tone).toBe('expired')
  })
})
