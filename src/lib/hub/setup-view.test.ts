import { channelHealth, seasonsMissingRate, parseNumField, buildSeasonRates } from './setup-view'

const now = new Date('2026-12-08T12:00:00Z')
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()

describe('channelHealth', () => {
  it('няма линк', () => { expect(channelHealth(undefined, now)).toBe('none') })
  it('грешки = failing', () => { expect(channelHealth({ last_ok_at: ago(1), fail_count: 2 }, now)).toBe('failing') })
  it('никога успешно = failing', () => { expect(channelHealth({ last_ok_at: null, fail_count: 0 }, now)).toBe('failing') })
  it('стара над 6 ч = stale', () => { expect(channelHealth({ last_ok_at: ago(7), fail_count: 0 }, now)).toBe('stale') })
  it('точно 6 ч = ok', () => { expect(channelHealth({ last_ok_at: ago(6), fail_count: 0 }, now)).toBe('ok') })
  it('скорошна = ok', () => { expect(channelHealth({ last_ok_at: ago(1), fail_count: 0 }, now)).toBe('ok') })
})

describe('seasonsMissingRate', () => {
  const seasons = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
  it('връща сезоните без цена', () => {
    expect(seasonsMissingRate(seasons, [{ seasonId: 'a' }]).map(s => s.id)).toEqual(['b'])
  })
  it('няма сезони', () => { expect(seasonsMissingRate([], [])).toEqual([]) })
  it('всички с цена', () => { expect(seasonsMissingRate(seasons, [{ seasonId: 'a' }, { seasonId: 'b' }])).toEqual([]) })
})

describe('parseNumField', () => {
  it('празно = null', () => { expect(parseNumField('  ')).toBeNull() })
  it('запетая', () => { expect(parseNumField('12,5')).toBe(12.5) })
  it('число', () => { expect(parseNumField('40')).toBe(40) })
})

describe('buildSeasonRates', () => {
  const seasons = [{ id: 's1', name: 'Лято' }, { id: 's2', name: 'Зима' }]
  it('пропуска празните редове', () => {
    expect(buildSeasonRates(seasons, { s1: { nightly: '90', weekend: '' } })).toEqual({ ok: true, rates: [{ seasonId: 's1', nightlyRate: 90, weekendRate: null }] })
  })
  it('уикенд без нощна е грешка', () => {
    const r = buildSeasonRates(seasons, { s2: { nightly: '', weekend: '100' } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('Зима')
  })
})
