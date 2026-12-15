import { suggestTotal, suggestTotalDetailed } from './pricing'

const base = { nightlyRate: 80, weekendRate: null, cleaningFee: null }

describe('suggestTotal', () => {
  it('prices a weekday-only stay (Mon-Thu nights)', () => {
    // 2026-12-07 е понеделник; нощи пн, вт, ср
    const r = suggestTotal({ ...base, weekendRate: 100, checkIn: '2026-12-07', checkOut: '2026-12-10' })
    expect(r).toMatchObject({ total: 240, nights: 3, weekendNights: 0 })
    expect(r!.description).toBe('3 нощувки × 80,00 €')
  })
  it('uses weekend rate for Friday and Saturday nights', () => {
    // чт, пт, съб, нд -> 2 делнични + 2 уикенд
    const r = suggestTotal({ ...base, weekendRate: 100, checkIn: '2026-12-10', checkOut: '2026-12-14' })
    expect(r).toMatchObject({ total: 80 * 2 + 100 * 2, nights: 4, weekendNights: 2 })
    expect(r!.description).toBe('2 нощувки × 80,00 € + 2 уикенд нощувки × 100,00 €')
  })
  it('falls back to nightly rate when weekendRate is null', () => {
    const r = suggestTotal({ ...base, checkIn: '2026-12-11', checkOut: '2026-12-13' })
    expect(r).toMatchObject({ total: 160, nights: 2, weekendNights: 0 })
  })
  it('adds cleaning fee once', () => {
    const r = suggestTotal({ ...base, weekendRate: 100, cleaningFee: 30, checkIn: '2026-12-11', checkOut: '2026-12-13' })
    expect(r!.total).toBe(230)
    expect(r!.description).toBe('2 уикенд нощувки × 100,00 € + почистване 30,00 €')
  })
  it('omits zero cleaning fee', () => {
    const r = suggestTotal({ ...base, cleaningFee: 0, checkIn: '2026-12-07', checkOut: '2026-12-08' })
    expect(r!.description).toBe('1 нощувка × 80,00 €')
  })
  it('returns null without nightly rate', () => {
    expect(suggestTotal({ ...base, nightlyRate: null, checkIn: '2026-12-07', checkOut: '2026-12-08' })).toBeNull()
  })
  it('returns null for invalid or reversed dates', () => {
    expect(suggestTotal({ ...base, checkIn: '2026-12-08', checkOut: '2026-12-08' })).toBeNull()
    expect(suggestTotal({ ...base, checkIn: '2026-12-09', checkOut: '2026-12-08' })).toBeNull()
    expect(suggestTotal({ ...base, checkIn: 'abc', checkOut: '2026-12-08' })).toBeNull()
    expect(suggestTotal({ ...base, checkIn: '2026-02-30', checkOut: '2026-03-05' })).toBeNull()
    expect(suggestTotal({ ...base, checkIn: '', checkOut: '' })).toBeNull()
  })
  it('handles a single night', () => {
    const r = suggestTotal({ ...base, weekendRate: 120, checkIn: '2026-12-12', checkOut: '2026-12-13' })
    expect(r).toMatchObject({ total: 120, nights: 1, weekendNights: 1 })
  })
  it('crosses a month boundary', () => {
    // 2026-01-30 е петък: пт, съб, нд (31.01 съб, 01.02 нд)
    const r = suggestTotal({ ...base, weekendRate: 100, checkIn: '2026-01-30', checkOut: '2026-02-02' })
    expect(r).toMatchObject({ total: 100 + 100 + 80, nights: 3, weekendNights: 2 })
  })
  it('keeps cents exact', () => {
    const r = suggestTotal({ nightlyRate: 33.33, weekendRate: 0.1, cleaningFee: 0.2, checkIn: '2026-12-10', checkOut: '2026-12-13' })
    // чт 33.33 + пт 0.10 + съб 0.10 + 0.20
    expect(r!.total).toBe(33.73)
    expect(r!.description).toBe('1 нощувка × 33,33 € + 2 уикенд нощувки × 0,10 € + почистване 0,20 €')
  })
})

describe('suggestTotal with seasons, pet and discount', () => {
  const seasons = [
    { id: 'mid', name: 'Междинен', start: '2027-06-01', end: '2027-06-30' },
    { id: 'high', name: 'Висок', start: '2027-07-01', end: '2027-08-31' },
  ]
  const seasonRates = { mid: { nightlyRate: 70, weekendRate: null }, high: { nightlyRate: 90, weekendRate: 110 } }
  const b = { nightlyRate: 50, weekendRate: null, cleaningFee: null, seasons, seasonRates }

  it('season rate overrides the base rate', () => {
    // 2027-07-05 е понеделник; 2 нощи
    const r = suggestTotal({ ...b, checkIn: '2027-07-05', checkOut: '2027-07-07' })
    expect(r!.total).toBe(180)
    expect(r!.description).toBe('2 нощувки × 90,00 € (Висок)')
    expect(r!.seasonBreakdown).toEqual([{ seasonName: 'Висок', nights: 2, rate: 90 }])
  })
  it('mixed stay mid -> high groups by rate and season', () => {
    // 29.06 вт, 30.06 ср (междинен), 01.07 чт (висок)
    const r = suggestTotal({ ...b, cleaningFee: 30, checkIn: '2027-06-29', checkOut: '2027-07-02' })
    expect(r!.total).toBe(70 * 2 + 90 + 30)
    expect(r!.description).toBe('2 нощувки × 70,00 € (Междинен) + 1 нощувка × 90,00 € (Висок) + почистване 30,00 €')
    expect(r!.seasonBreakdown).toEqual([
      { seasonName: 'Междинен', nights: 2, rate: 70 },
      { seasonName: 'Висок', nights: 1, rate: 90 },
    ])
  })
  it('weekend rate inside a season', () => {
    // чт 08.07, пт 09.07, сб 10.07, нд 11.07 -> 2 делнични + 2 уикенд
    const r = suggestTotal({ ...b, checkIn: '2027-07-08', checkOut: '2027-07-12' })
    expect(r).toMatchObject({ total: 90 * 2 + 110 * 2, nights: 4, weekendNights: 2 })
    expect(r!.description).toBe('2 нощувки × 90,00 € (Висок) + 2 уикенд нощувки × 110,00 € (Висок)')
  })
  it('falls back to the base rate when the property has no rate for the season', () => {
    const r = suggestTotal({ ...b, seasonRates: { mid: seasonRates.mid }, checkIn: '2027-07-05', checkOut: '2027-07-07' })
    expect(r!.total).toBe(100)
    expect(r!.description).toBe('2 нощувки × 50,00 €')
  })
  it('nights outside any season use the base rate without parentheses', () => {
    const r = suggestTotal({ ...b, checkIn: '2027-09-06', checkOut: '2027-09-07' })
    expect(r!.description).toBe('1 нощувка × 50,00 €')
    expect(r!.seasonBreakdown).toEqual([{ seasonName: null, nights: 1, rate: 50 }])
  })
  it('no base and no season rate -> missing nights', () => {
    const d = suggestTotalDetailed({ ...b, nightlyRate: null, checkIn: '2027-06-29', checkOut: '2027-07-04' })
    // 29.06, 30.06 междинен; 01-03.07 висок -> всички имат цена
    expect(d.ok).toBe(true)
    const m = suggestTotalDetailed({ ...b, nightlyRate: null, checkIn: '2027-08-30', checkOut: '2027-09-03' })
    expect(m).toEqual({ ok: false, reason: 'missing', missingNights: 2 })
    expect(suggestTotal({ ...b, nightlyRate: null, checkIn: '2027-08-30', checkOut: '2027-09-03' })).toBeNull()
  })
  it('invalid dates are reported as invalid', () => {
    expect(suggestTotalDetailed({ ...b, checkIn: '2027-07-05', checkOut: '2027-07-05' })).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('season boundaries are inclusive on both ends, checkout exclusive', () => {
    // нощ 30.06 (последен ден на междинен) и 01.07 (първи на висок)
    const edge = suggestTotal({ ...b, checkIn: '2027-06-30', checkOut: '2027-07-02' })
    expect(edge!.total).toBe(70 + 90)
    // нощ 31.08 е последна на висок; 01.09 вече няма сезон
    const end = suggestTotal({ ...b, checkIn: '2027-08-31', checkOut: '2027-09-02' })
    expect(end!.total).toBe(90 + 50)
    // checkout на 01.07 не брои нощта 01.07
    const out = suggestTotal({ ...b, checkIn: '2027-06-29', checkOut: '2027-07-01' })
    expect(out!.total).toBe(140)
    expect(out!.seasonBreakdown).toEqual([{ seasonName: 'Междинен', nights: 2, rate: 70 }])
  })
  it('pet fee per stay', () => {
    const r = suggestTotal({ ...b, hasPet: true, petsAllowed: true, petFee: 20, petFeeMode: 'stay', checkIn: '2027-07-05', checkOut: '2027-07-08' })
    expect(r!.total).toBe(270 + 20)
    expect(r!.petFee).toBe(20)
    expect(r!.description).toBe('3 нощувки × 90,00 € (Висок) + куче 20,00 €')
  })
  it('pet fee per night', () => {
    const r = suggestTotal({ ...b, hasPet: true, petsAllowed: true, petFee: 5, petFeeMode: 'night', checkIn: '2027-07-05', checkOut: '2027-07-08' })
    expect(r!.total).toBe(270 + 15)
    expect(r!.petFee).toBe(15)
  })
  it('pet fee ignored when pets not allowed, no pet, or zero fee', () => {
    const args = { ...b, petFee: 20, checkIn: '2027-07-05', checkOut: '2027-07-06' }
    expect(suggestTotal({ ...args, hasPet: true, petsAllowed: false })!.total).toBe(90)
    expect(suggestTotal({ ...args, hasPet: false, petsAllowed: true })!.total).toBe(90)
    expect(suggestTotal({ ...args, hasPet: true, petsAllowed: true, petFee: 0 })!.petFee).toBeUndefined()
    expect(suggestTotal({ ...args, hasPet: true, petsAllowed: false })!.petFee).toBeUndefined()
  })
  it('discount subtracts after everything and appears in the description', () => {
    const r = suggestTotal({ ...b, cleaningFee: 30, hasPet: true, petsAllowed: true, petFee: 20, discount: 30, checkIn: '2027-07-05', checkOut: '2027-07-06' })
    expect(r!.total).toBe(90 + 30 + 20 - 30)
    expect(r!.discount).toBe(30)
    expect(r!.description).toBe('1 нощувка × 90,00 € (Висок) + почистване 30,00 € + куче 20,00 € − намаление 30,00 €')
  })
  it('discount larger than total gives 0', () => {
    expect(suggestTotal({ ...b, discount: 1000, checkIn: '2027-07-05', checkOut: '2027-07-06' })!.total).toBe(0)
  })
  it('keeps cents exact with seasons, pet and discount', () => {
    const r = suggestTotal({
      nightlyRate: 10, weekendRate: null, cleaningFee: 0.2,
      seasons: [{ id: 's', name: 'С', start: '2027-07-01', end: '2027-07-31' }],
      seasonRates: { s: { nightlyRate: 33.33, weekendRate: 0.1 } },
      hasPet: true, petsAllowed: true, petFee: 0.1, petFeeMode: 'night', discount: 0.05,
      checkIn: '2027-07-08', checkOut: '2027-07-11', // чт, пт, съб
    })
    // 33.33 + 0.10 + 0.10 + 0.20 + 0.30 - 0.05 = 33.98
    expect(r!.total).toBe(33.98)
  })
})

describe('промоции за дълъг престой', () => {
  const p43 = { id: 'p43', kind: 'free_nights' as const, minNights: 4, payNights: 3, percent: null }
  const p75 = { id: 'p75', kind: 'free_nights' as const, minNights: 7, payNights: 5, percent: null }
  const pct = { id: 'pct', kind: 'percent' as const, minNights: 1, payNights: null, percent: 10 }
  const low = { id: 's1', name: 'Нисък', start: '2027-06-01', end: '2027-06-30', promos: [p43, p75] }
  const high = { id: 's2', name: 'Висок', start: '2027-07-09', end: '2027-08-26', promos: [pct] }
  const rates = { s1: { nightlyRate: 75, weekendRate: null }, s2: { nightlyRate: 118, weekendRate: null } }
  const input = { nightlyRate: 100, weekendRate: null, cleaningFee: null, seasons: [low, high], seasonRates: rates }

  it('4 нощувки: плащат се 3', () => {
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-06-07', checkOut: '2027-06-11' })
    expect(r.ok && r.total).toBe(225)
    expect(r.ok && r.promo).toEqual({ label: 'Промоция 4 за 3: −75,00 €', amount: 75 })
  })
  it('7 нощувки: взема се по-изгодното "7 за 5"', () => {
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-06-07', checkOut: '2027-06-14' })
    expect(r.ok && r.total).toBe(375)
  })
  it('9 нощувки: 7 за 5 и 2 по пълна цена', () => {
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-06-07', checkOut: '2027-06-16' })
    expect(r.ok && r.total).toBe(9 * 75 - 150)
  })
  it('3 нощувки: без промоция', () => {
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-06-07', checkOut: '2027-06-10' })
    expect(r.ok && r.total).toBe(225)
    expect(r.ok && r.promo).toBeUndefined()
  })
  it('процент за сезона', () => {
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-07-12', checkOut: '2027-07-15' })
    expect(r.ok && r.total).toBe(318.6)
  })
  it('ръчно намаление замества промоцията', () => {
    const r = suggestTotalDetailed({ ...input, discount: 20, checkIn: '2027-06-07', checkOut: '2027-06-11' })
    expect(r.ok && r.total).toBe(280)
    expect(r.ok && r.promo).toBeUndefined()
  })
  it('престой през два сезона: броят са само нощите на сезона с правилото', () => {
    // 29.06 и 30.06 са в Нисък (по-малко от 4 нощи), 01.07 няма сезон
    const r = suggestTotalDetailed({ ...input, checkIn: '2027-06-29', checkOut: '2027-07-01' })
    expect(r.ok && r.promo).toBeUndefined()
  })
})
