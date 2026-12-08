import { quoteForStay, type QuoteProperty } from './reservation-quote'

const prop: QuoteProperty = {
  nightlyRate: 100, weekendRate: null, cleaningFee: 20, petsAllowed: true, petFee: 10, petFeeMode: 'stay', seasonRates: [],
}

describe('quoteForStay', () => {
  it('computes a total from the property rates', () => {
    expect(quoteForStay(prop, [], { checkIn: '2026-12-14', checkOut: '2026-12-16', hasPet: false, discount: null })).toEqual({ total: 220 })
  })
  it('applies pet fee and discount', () => {
    expect(quoteForStay(prop, [], { checkIn: '2026-12-14', checkOut: '2026-12-16', hasPet: true, discount: 30 })).toEqual({ total: 200 })
  })
  it('reports missing prices', () => {
    expect(quoteForStay({ ...prop, nightlyRate: null }, [], { checkIn: '2026-12-14', checkOut: '2026-12-16', hasPet: false, discount: null })).toEqual({ total: null, missingNights: 2 })
  })
  it('returns null total for invalid range', () => {
    expect(quoteForStay(prop, [], { checkIn: '2026-12-16', checkOut: '2026-12-14', hasPet: false, discount: null }).total).toBeNull()
  })
})
