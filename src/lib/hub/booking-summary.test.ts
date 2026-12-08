import { remainingAmount, validateNewReservation, missingRatesHint, summaryLines } from './booking-summary'

describe('remainingAmount', () => {
  it('is null without a total', () => { expect(remainingAmount(null, 10)).toBeNull() })
  it('subtracts paid and never goes below zero', () => {
    expect(remainingAmount(300, 100)).toBe(200)
    expect(remainingAmount(100, 150)).toBe(0)
    expect(remainingAmount(100.1, 0.2)).toBe(99.9)
  })
})

describe('missingRatesHint', () => {
  it('is empty for zero', () => { expect(missingRatesHint(0)).toBe('') })
  it('pluralises', () => {
    expect(missingRatesHint(1)).toBe('Няма цена за 1 нощ. Въведи сумата ръчно.')
    expect(missingRatesHint(3)).toBe('Няма цена за 3 нощи. Въведи сумата ръчно.')
  })
})

describe('summaryLines', () => {
  it('maps price lines, marking discounts', () => {
    expect(summaryLines([{ label: '2 нощувки × 80,00 €', amount: 160 }, { label: 'намаление 10,00 €', amount: -10 }]))
      .toEqual([{ label: '2 нощувки × 80,00 €', amount: 160, negative: false }, { label: 'намаление 10,00 €', amount: -10, negative: true }])
  })
})

describe('validateNewReservation', () => {
  const ok = { propertyId: 'p', checkIn: '2026-08-01', checkOut: '2026-08-03', guestName: 'Иван', guestPhone: '08881234', adults: 2 }
  it('accepts a complete form', () => { expect(validateNewReservation(ok)).toEqual({}) })
  it('flags every missing field in Bulgarian', () => {
    expect(validateNewReservation({ propertyId: '', checkIn: '', checkOut: '', guestName: ' ', guestPhone: '12', adults: 0 })).toEqual({
      propertyId: 'Избери имот', dates: 'Избери дати за настаняване и напускане', guestName: 'Въведи име',
      guestPhone: 'Въведи телефон (поне 5 знака)', adults: 'Поне 1 възрастен',
    })
  })
})
