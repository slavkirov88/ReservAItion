import { buildOccupancy, feedEvents } from './occupancy'

const base = {
  reservations: [
    { id: 'r1', guest_name: 'Иван', check_in_date: '2026-07-10T00:00:00+00:00', check_out_date: '2026-07-14T00:00:00+00:00', status: 'confirmed' },
    { id: 'r2', guest_name: 'Мария', check_in_date: '2026-07-20', check_out_date: null, status: 'hold' },
    { id: 'r3', guest_name: 'Стоян', check_in_date: '2026-07-25', check_out_date: '2026-07-27', status: 'cancelled' },
    { id: 'r4', guest_name: 'Петър', check_in_date: '2026-07-28', check_out_date: '2026-07-30', status: 'inquiry' },
  ],
  external: [
    { id: 'e1', channel: 'airbnb' as const, start_date: '2026-08-01', end_date: '2026-08-04', removed_at: null },
    { id: 'e2', channel: 'booking' as const, start_date: '2026-08-10', end_date: '2026-08-12', removed_at: null },
    { id: 'e3', channel: 'booking' as const, start_date: '2026-08-15', end_date: '2026-08-17', removed_at: '2026-07-01T00:00:00Z' },
  ],
  manual: [{ id: 'm1', start_date: '2026-09-01', end_date: '2026-09-03', reason: 'Ремонт' }],
}

describe('buildOccupancy', () => {
  const items = buildOccupancy(base)
  it('counts only confirmed and hold reservations', () => {
    expect(items.filter(i => i.source === 'direct' || i.source === 'hold').map(i => i.refId)).toEqual(['r1', 'r2'])
  })
  it('slices timestamps to days and gives a null checkout one night', () => {
    expect(items.find(i => i.refId === 'r1')).toMatchObject({ start: '2026-07-10', end: '2026-07-14', source: 'direct' })
    expect(items.find(i => i.refId === 'r2')).toMatchObject({ start: '2026-07-20', end: '2026-07-21', source: 'hold' })
  })
  it('ignores removed external blocks', () => {
    expect(items.some(i => i.refId === 'e3')).toBe(false)
  })
  it('includes manual blocks and sorts by start', () => {
    expect(items.some(i => i.source === 'manual')).toBe(true)
    const starts = items.map(i => i.start)
    expect([...starts].sort()).toEqual(starts)
  })
})

describe('feedEvents', () => {
  const items = buildOccupancy(base)
  it('Booking feed omits Booking-origin items (no echo loop) but has Airbnb ones', () => {
    const ev = feedEvents('booking', items)
    expect(ev.some(e => e.uid.includes('booking-e2'))).toBe(false)
    expect(ev.some(e => e.uid.includes('airbnb-e1'))).toBe(true)
    expect(ev.some(e => e.uid.includes('direct-r1'))).toBe(true)
  })
  it('Airbnb feed is the mirror image', () => {
    const ev = feedEvents('airbnb', items)
    expect(ev.some(e => e.uid.includes('airbnb-e1'))).toBe(false)
    expect(ev.some(e => e.uid.includes('booking-e2'))).toBe(true)
  })
  it('exposes no guest data: summary is always "Заето"', () => {
    for (const e of feedEvents('booking', items)) {
      expect(e.summary).toBe('Заето')
      expect(e.description ?? '').toBe('')
    }
  })
})
