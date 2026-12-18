import { parseGroupBody } from './group-body'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const base = {
  checkIn: '2027-07-10', checkOut: '2027-07-14', guestName: 'Мария', guestPhone: '0888123456',
  items: [{ propertyId: A, adults: 2 }, { propertyId: B, adults: 2, totalAmount: 320 }],
}
const today = '2026-12-18'

describe('parseGroupBody', () => {
  it('accepts two apartments and fills defaults', () => {
    const r = parseGroupBody(base, today)
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.value.mode).toBe('hold'); expect(r.value.items[0].children).toBe(0) }
  })
  it('needs at least two apartments', () => {
    expect(parseGroupBody({ ...base, items: [base.items[0]] }, today).ok).toBe(false)
  })
  it('rejects the same apartment twice', () => {
    const r = parseGroupBody({ ...base, items: [base.items[0], { propertyId: A, adults: 1 }] }, today)
    expect(r).toEqual({ ok: false, error: 'Един апартамент е избран два пъти' })
  })
  it('rejects more than five apartments', () => {
    const items = Array.from({ length: 6 }, (_, i) => ({ propertyId: `${i}${i}${i}${i}${i}${i}${i}${i}-1111-4111-8111-111111111111`, adults: 1 }))
    expect(parseGroupBody({ ...base, items }, today).ok).toBe(false)
  })
  it('rejects bad dates and past holds', () => {
    expect(parseGroupBody({ ...base, checkOut: '2027-07-10' }, today).ok).toBe(false)
    expect(parseGroupBody({ ...base, checkIn: '2026-12-01', checkOut: '2026-12-03' }, today).ok).toBe(false)
    expect(parseGroupBody({ ...base, checkIn: '2026-12-01', checkOut: '2026-12-03', mode: 'confirmed' }, today).ok).toBe(true)
  })
})
