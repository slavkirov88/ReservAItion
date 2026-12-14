import { summarizeStays } from './guest-stats'

describe('summarizeStays', () => {
  it('counts only confirmed stays', () => {
    const s = summarizeStays([
      { status: 'confirmed', check_in_date: '2026-07-01', check_out_date: '2026-07-05', paid_amount: 100 },
      { status: 'confirmed', check_in_date: '2026-08-10', check_out_date: '2026-08-12', paid_amount: '50.5' },
      { status: 'hold', check_in_date: '2026-09-01', check_out_date: '2026-09-03', paid_amount: 0 },
      { status: 'cancelled', check_in_date: '2026-10-01', check_out_date: '2026-10-03', paid_amount: 20 },
    ])
    expect(s).toEqual({ stays: 2, nights: 6, paid: 150.5, last: '2026-08-10' })
  })
  it('is empty for no rows', () => {
    expect(summarizeStays([])).toEqual({ stays: 0, nights: 0, paid: 0, last: null })
  })
})
