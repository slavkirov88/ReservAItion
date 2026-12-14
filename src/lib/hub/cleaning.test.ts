import { buildCleaningSchedule } from './cleaning'
import { UNKNOWN_PREP, type GuestPrep } from './types'

const prep = (adults: number, extra: Partial<GuestPrep> = {}): GuestPrep =>
  ({ adults, children: 0, cot: false, extraTowels: 0, extraSheets: 0, note: '', known: true, ...extra })
const stay = (id: string, propertyId: string, start: string, end: string, p = UNKNOWN_PREP) =>
  ({ id, propertyId, start, end, source: 'direct' as const, label: id, prep: p })

const W = { from: '2026-07-06', to: '2026-07-13' }

describe('buildCleaningSchedule', () => {
  it('creates a turnover on checkout day and flags a same-day arrival', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-08', '2026-07-10', prep(2, { children: 1, cot: true }))],
      [], W.from, W.to,
    )
    const t = jobs.find(j => j.kind === 'turnover' && j.date === '2026-07-08')!
    expect(t.sameDayArrival).toBe(true)
    expect(t.prep).toMatchObject({ adults: 2, children: 1, cot: true })
    expect(t.prepFor).toBe('arrival')
  })
  it('turnover without same-day arrival still shows the next arrival', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-11', '2026-07-12', prep(3))],
      [], W.from, W.to,
    )
    const t = jobs.find(j => j.date === '2026-07-08')!
    expect(t.sameDayArrival).toBe(false)
    expect(t.prepDate).toBe('2026-07-11')
  })
  it('mid-stay cleaning on day 4 for a 5-night stay (arrival day = day 1)', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-06', '2026-07-11', prep(2))], [], W.from, W.to)
    expect(jobs.filter(j => j.kind === 'midstay').map(j => j.date)).toEqual(['2026-07-09'])
  })
  it('no mid-stay for a 4-night stay', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-06', '2026-07-10')], [], W.from, W.to)
    expect(jobs.some(j => j.kind === 'midstay')).toBe(false)
  })
  it('repeats mid-stay every 4 days on a 9-night stay', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-01', '2026-07-10')], [], '2026-07-01', '2026-07-31')
    expect(jobs.filter(j => j.kind === 'midstay').map(j => j.date)).toEqual(['2026-07-04', '2026-07-08'])
  })
  it('includes manual extra cleanings with their note and time', () => {
    const jobs = buildCleaningSchedule([], [{ id: 't1', propertyId: 'p1', date: '2026-07-09', time: '12:00', note: 'по желание на госта' }], W.from, W.to)
    expect(jobs).toHaveLength(1)
    expect(jobs[0]).toMatchObject({ kind: 'extra', time: '12:00', note: 'по желание на госта' })
  })
  it('excludes jobs outside the range', () => {
    expect(buildCleaningSchedule([stay('a', 'p1', '2026-06-01', '2026-06-05')], [], W.from, W.to)).toEqual([])
  })
  it('unknown guests pass through as known=false', () => {
    const [t] = buildCleaningSchedule([stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-08', '2026-07-09')], [], W.from, W.to)
    expect(t.prep?.known).toBe(false)
  })
  it('sorts by date, then time, then property', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p2', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-02', '2026-07-08')],
      [{ id: 't', propertyId: 'p1', date: '2026-07-08', time: '09:00', note: '' }], W.from, W.to,
    )
    expect(jobs.map(j => `${j.date}|${j.propertyId}|${j.kind}`)).toEqual([
      '2026-07-08|p1|extra', '2026-07-08|p1|turnover', '2026-07-08|p2|turnover',
    ])
  })
  it('отказано междинно го няма, останалите си остават, а преместеното е на новата дата', () => {
    const o = { '2026-07-04': null, '2026-07-08': '2026-07-07' }
    const jobs = buildCleaningSchedule([{ ...stay('a', 'p1', '2026-07-01', '2026-07-16'), midstayOverrides: o }], [], '2026-07-01', '2026-07-31')
    expect(jobs.filter(j => j.kind === 'midstay').map(j => j.date)).toEqual(['2026-07-07', '2026-07-12'])
    expect(jobs.filter(j => j.kind === 'turnover').map(j => j.date)).toEqual(['2026-07-16'])
  })
})
