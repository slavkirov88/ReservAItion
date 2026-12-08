import { parseListQuery, sanitizeSearch, toListRow, LIST_LIMIT } from './reservation-list'

const ID = '123e4567-e89b-42d3-a456-426614174000'
const q = (o: Record<string, string>) => parseListQuery(new URLSearchParams(o))

describe('parseListQuery', () => {
  it('has sane defaults', () => {
    const r = q({})
    expect(r).toEqual({ ok: true, value: { q: '', status: 'all', propertyId: null, period: 'upcoming', order: 'asc' } })
  })
  it('past defaults to newest first', () => {
    const r = q({ period: 'past' })
    expect(r.ok && r.value.order).toBe('desc')
  })
  it('accepts explicit values', () => {
    const r = q({ status: 'hold', propertyId: ID, period: 'all', order: 'desc', q: ' Иван ' })
    expect(r).toEqual({ ok: true, value: { q: 'Иван', status: 'hold', propertyId: ID, period: 'all', order: 'desc' } })
  })
  it('rejects bad values', () => {
    expect(q({ status: 'x' }).ok).toBe(false)
    expect(q({ period: 'x' }).ok).toBe(false)
    expect(q({ propertyId: 'nope' }).ok).toBe(false)
    expect(q({ order: 'up' }).ok).toBe(false)
    expect(q({ q: 'a'.repeat(101) }).ok).toBe(false)
  })
  it('rejects unknown parameters', () => {
    expect(q({ foo: '1' }).ok).toBe(false)
  })
  it('exposes the limit', () => { expect(LIST_LIMIT).toBe(200) })
})

describe('sanitizeSearch', () => {
  it('removes characters that break PostgREST filters', () => {
    expect(sanitizeSearch('a,b(c)%_*"\\d')).toBe('abcd')
  })
  it('keeps names and phones', () => {
    expect(sanitizeSearch('Иван Петров +359 88-12.3')).toBe('Иван Петров +359 88-12.3')
  })
})

describe('toListRow', () => {
  const raw = {
    id: 'r1', guest_name: 'Иван', guest_phone: '0888', property_id: 'p1', status: 'confirmed',
    check_in_date: '2026-12-20', check_out_date: '2026-12-23T00:00:00+00:00', total_amount: '300.00', paid_amount: 100,
    hold_expires_at: null, has_pet: false, discount_amount: null, properties: { name: 'Студио', city: 'Созопол' },
  }
  it('maps and computes nights and remaining', () => {
    const r = toListRow(raw)
    expect(r).toMatchObject({ id: 'r1', propertyName: 'Студио', city: 'Созопол', checkOut: '2026-12-23', nights: 3, total: 300, paid: 100, remaining: 200 })
  })
  it('handles joined array, missing total and null checkout', () => {
    const r = toListRow({ ...raw, properties: [{ name: 'А', city: null }], total_amount: null, paid_amount: null, check_out_date: null })
    expect(r).toMatchObject({ propertyName: 'А', city: null, total: null, paid: 0, remaining: null, checkOut: '2026-12-21', nights: 1 })
  })
  it('never reports negative remaining', () => {
    expect(toListRow({ ...raw, paid_amount: 400 }).remaining).toBe(0)
  })
})
