import { parseReservationUpdateBody } from './reservation-update-body'

const ID = '123e4567-e89b-42d3-a456-426614174000'
const ok = (b: unknown) => {
  const r = parseReservationUpdateBody(b)
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const bad = (b: unknown) => {
  const r = parseReservationUpdateBody(b)
  expect(r.ok).toBe(false)
  return r.ok ? '' : r.error
}

describe('parseReservationUpdateBody', () => {
  it('accepts dates only', () => {
    expect(ok({ checkIn: '2026-12-20', checkOut: '2026-12-22' })).toEqual({ checkIn: '2026-12-20', checkOut: '2026-12-22' })
  })
  it('accepts dates with total', () => {
    expect(ok({ checkIn: '2026-12-20', checkOut: '2026-12-22', totalAmount: 250.5 }).totalAmount).toBe(250.5)
  })
  it('accepts property only', () => {
    expect(ok({ propertyId: ID })).toEqual({ propertyId: ID })
  })
  it('accepts dates and property together', () => {
    expect(ok({ propertyId: ID, checkIn: '2026-12-20', checkOut: '2026-12-21' }).propertyId).toBe(ID)
  })
  it('rejects when neither dates nor property given', () => {
    bad({})
    bad({ totalAmount: 100 })
  })
  it('rejects invalid dates', () => {
    bad({ checkIn: '2026-02-30', checkOut: '2026-03-02' })
    bad({ checkIn: '20.12.2026', checkOut: '2026-12-22' })
    bad({ checkIn: 5, checkOut: '2026-12-22' })
  })
  it('rejects only one date', () => {
    bad({ checkIn: '2026-12-20' })
    bad({ checkOut: '2026-12-22' })
  })
  it('rejects checkOut equal or before checkIn', () => {
    bad({ checkIn: '2026-12-20', checkOut: '2026-12-20' })
    bad({ checkIn: '2026-12-20', checkOut: '2026-12-19' })
  })
  it('rejects bad UUID', () => {
    bad({ propertyId: 'nope' })
    bad({ propertyId: '' })
  })
  it('rejects stays over 365 nights, allows exactly 365', () => {
    bad({ checkIn: '2027-01-01', checkOut: '2028-01-02' })
    ok({ checkIn: '2027-01-01', checkOut: '2028-01-01' })
  })
  it('rejects bad totals', () => {
    bad({ propertyId: ID, totalAmount: -1 })
    bad({ propertyId: ID, totalAmount: 10.123 })
    bad({ propertyId: ID, totalAmount: '100' })
  })
  it('rejects unknown keys and non-objects', () => {
    bad({ propertyId: ID, status: 'confirmed' })
    bad(null)
    bad('x')
  })
})
