import { suggestTotal } from './pricing'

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
