import { BLOCK_COLUMNS, EXPENSE_COLUMNS, RESERVATION_COLUMNS, linkShowsMoney, mapBlocks, mapExpenses, mapReservations, ownerPeriods } from './finance-store'

describe('finance-store', () => {
  it('maps reservation rows and numeric strings', () => {
    expect(mapReservations([{ property_id: 'p', status: 'confirmed', check_in_date: '2026-06-01', check_out_date: '2026-06-03', total_amount: '200.50', paid_amount: null, guest_name: 'X' }]))
      .toEqual([{ propertyId: 'p', status: 'confirmed', checkIn: '2026-06-01', checkOut: '2026-06-03', totalAmount: 200.5, paidAmount: null }])
  })
  it('maps blocks and removed flag', () => {
    const [b] = mapBlocks([{ property_id: 'p', channel: 'airbnb', start_date: '2026-06-01', end_date: '2026-06-02', total_amount: null, paid_amount: null, removed_at: '2026-06-01T00:00:00Z' }])
    expect(b.removed).toBe(true)
    expect(b.totalAmount).toBeNull()
  })
  it('maps expenses', () => {
    expect(mapExpenses([{ property_id: 'p', expense_date: '2026-06-01', category: 'water', amount: '12.3', note: 'secret' }]))
      .toEqual([{ propertyId: 'p', date: '2026-06-01', category: 'water', amount: 12.3 }])
  })
  it('computes year and month periods', () => {
    expect(ownerPeriods('2026-12-08')).toEqual({ year: { from: '2026-01-01', to: '2027-01-01' }, month: { from: '2026-12-01', to: '2027-01-01' } })
    expect(ownerPeriods('2026-03-15').month).toEqual({ from: '2026-03-01', to: '2026-04-01' })
  })
  it('selects never include PII columns', () => {
    for (const cols of [RESERVATION_COLUMNS, BLOCK_COLUMNS, EXPENSE_COLUMNS]) {
      expect(cols).not.toMatch(/guest|phone|note|email|info/i)
    }
  })
  it('only owner links show money; cleaner links never', () => {
    expect(linkShowsMoney('owner')).toBe(true)
    expect(linkShowsMoney('cleaner')).toBe(false)
    expect(linkShowsMoney(undefined)).toBe(false)
  })
})
