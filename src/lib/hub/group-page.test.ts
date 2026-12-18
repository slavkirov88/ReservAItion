import { buildGroupView, type GroupItemRow } from './group-page'

const row = (o: Partial<GroupItemRow>): GroupItemRow => ({
  propertyName: 'Студио 222', checkIn: '2027-07-10', checkOut: '2027-07-14', status: 'hold', total: 400, paid: null, holdExpiresAt: '2026-12-20T10:00:00.000Z', ...o,
})

describe('buildGroupView', () => {
  it('sums the group and asks for the shared deposit while on hold', () => {
    const v = buildGroupView([row({}), row({ propertyName: 'Студио 224', total: 320 })], 216)
    expect(v.state).toBe('hold')
    expect(v.total).toBe(720)
    expect(v.depositDue).toBe(216)
    expect(v.remaining).toBe(720)
    expect(v.holdUntil).toBe('2026-12-20T10:00:00.000Z')
    expect(v.items.map(i => i.nights)).toEqual([4, 4])
  })
  it('no total when a price is missing', () => {
    const v = buildGroupView([row({}), row({ total: null })], null)
    expect(v.total).toBeNull()
    expect(v.depositDue).toBeNull()
    expect(v.remaining).toBeNull()
  })
  it('is confirmed once nothing is on hold and shows what is left', () => {
    const v = buildGroupView([row({ status: 'confirmed', paid: 100, holdExpiresAt: null }), row({ status: 'confirmed', paid: 116, total: 320, holdExpiresAt: null })], 216)
    expect(v.state).toBe('confirmed')
    expect(v.depositDue).toBeNull()
    expect(v.remaining).toBe(504)
    expect(v.holdUntil).toBeNull()
  })
  it('hides cancelled apartments and closes when all are cancelled', () => {
    expect(buildGroupView([row({}), row({ status: 'cancelled' })], 100).items).toHaveLength(1)
    expect(buildGroupView([row({ status: 'cancelled' })], 100).state).toBe('closed')
  })
})
