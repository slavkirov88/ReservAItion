import { copyPriceDraft, parseCopyYearBody, planSeasonCopy, scaleMoney, shiftYear } from './price-copy'

describe('scaleMoney', () => {
  it('прилага процент и закръглява до цент', () => {
    expect(scaleMoney(100, 10)).toBe(110)
    expect(scaleMoney(100, -10)).toBe(90)
    expect(scaleMoney(33.33, 5)).toBe(35)
    expect(scaleMoney(80, 0)).toBe(80)
  })
})

describe('copyPriceDraft', () => {
  const src = {
    nightlyRate: 80, weekendRate: 100, cleaningFee: 20,
    seasonRates: [{ seasonId: 'a', nightlyRate: 120, weekendRate: 150 }, { seasonId: 'b', nightlyRate: 60, weekendRate: null }],
  }
  it('копира без промяна при 0 %', () => {
    expect(copyPriceDraft(src, [{ id: 'a' }, { id: 'b' }, { id: 'c' }], 0)).toEqual({
      nightlyRate: '80', weekendRate: '100', cleaningFee: '20',
      rates: { a: { nightly: '120', weekend: '150' }, b: { nightly: '60', weekend: '' }, c: { nightly: '', weekend: '' } },
    })
  })
  it('променя цените с процент, но не почистването', () => {
    const d = copyPriceDraft(src, [{ id: 'a' }], 10)
    expect(d.nightlyRate).toBe('88')
    expect(d.weekendRate).toBe('110')
    expect(d.cleaningFee).toBe('20')
    expect(d.rates.a).toEqual({ nightly: '132', weekend: '165' })
  })
  it('празни цени остават празни', () => {
    const d = copyPriceDraft({ nightlyRate: null, weekendRate: null, cleaningFee: null, seasonRates: [] }, [], 20)
    expect(d).toEqual({ nightlyRate: '', weekendRate: '', cleaningFee: '', rates: {} })
  })
})

describe('shiftYear', () => {
  it('мести с година', () => { expect(shiftYear('2027-06-15', 1)).toBe('2028-06-15') })
  it('29 февруари в невисокосна година става 28', () => {
    expect(shiftYear('2028-02-29', 1)).toBe('2029-02-28')
    expect(shiftYear('2027-02-28', 1)).toBe('2028-02-28')
  })
})

describe('planSeasonCopy', () => {
  const seasons = [
    { id: '1', name: 'Нисък', startDate: '2027-01-01', endDate: '2027-06-14' },
    { id: '2', name: 'Висок', startDate: '2027-06-15', endDate: '2027-09-15' },
    { id: '3', name: 'Зима', startDate: '2027-12-15', endDate: '2028-01-10' },
  ]
  it('пренася сезоните с година напред, а застъпващите се пропуска', () => {
    const p = planSeasonCopy(seasons, 2027)
    expect(p.create.map(c => [c.sourceId, c.startDate, c.endDate])).toEqual([
      ['2', '2028-06-15', '2028-09-15'],
      ['3', '2028-12-15', '2029-01-10'],
    ])
    expect(p.skipped).toEqual([{ name: 'Нисък', reason: 'застъпва се със „Зима“' }])
  })
  it('няма какво да копира за година без сезони', () => {
    expect(planSeasonCopy(seasons, 2030)).toEqual({ create: [], skipped: [] })
  })
  it('не копира вече копирани сезони', () => {
    const again = [...seasons, { id: '9', name: 'Висок', startDate: '2028-06-15', endDate: '2028-09-15' }]
    const p = planSeasonCopy(again, 2027)
    expect(p.create.map(c => c.sourceId)).toEqual(['3'])
    expect(p.skipped.map(x => x.name)).toEqual(['Нисък', 'Висок'])
  })
})

describe('parseCopyYearBody', () => {
  it('приема година и процент', () => {
    expect(parseCopyYearBody({ fromYear: 2027, percent: 5 })).toEqual({ ok: true, value: { fromYear: 2027, percent: 5 } })
  })
  it('процентът по подразбиране е 0', () => {
    expect(parseCopyYearBody({ fromYear: 2027 })).toEqual({ ok: true, value: { fromYear: 2027, percent: 0 } })
  })
  it('отказва невалидни стойности', () => {
    expect(parseCopyYearBody({ fromYear: 1999 }).ok).toBe(false)
    expect(parseCopyYearBody({ fromYear: 2027, percent: 500 }).ok).toBe(false)
    expect(parseCopyYearBody({ fromYear: '2027' }).ok).toBe(false)
  })
})

describe('planSeasonCopy с няколко периода', () => {
  it('пренася и допълнителните периоди с една година напред', () => {
    const plan = planSeasonCopy([{ id: 'a', name: 'Нисък', startDate: '2026-06-01', endDate: '2026-06-16', extra: [{ startDate: '2026-09-14', endDate: '2026-09-30' }] }], 2026)
    expect(plan.skipped).toEqual([])
    expect(plan.create).toEqual([{ sourceId: 'a', name: 'Нисък', startDate: '2027-06-01', endDate: '2027-06-16', extra: [{ startDate: '2027-09-14', endDate: '2027-09-30' }] }])
  })
  it('пропуска сезон, ако допълнителен период се застъпва с налична година', () => {
    const plan = planSeasonCopy([
      { id: 'a', name: 'Нисък', startDate: '2026-06-01', endDate: '2026-06-16', extra: [{ startDate: '2026-09-14', endDate: '2026-09-30' }] },
      { id: 'b', name: 'Среден', startDate: '2027-09-20', endDate: '2027-09-25' },
    ], 2026)
    expect(plan.create).toEqual([])
    expect(plan.skipped[0].name).toBe('Нисък')
  })
})
