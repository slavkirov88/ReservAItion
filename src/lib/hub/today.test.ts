import { reservationHref, alertPropertyId, buildAttention, buildTodayLists, type ResInput, type LinkInput } from './today'

const NOW = new Date('2026-12-08T10:00:00Z')
const TODAY = '2026-12-08'

const res = (o: Partial<ResInput> = {}): ResInput => ({
  id: 'r1', propertyName: 'Студио 1', guestName: 'Иван', status: 'confirmed',
  checkIn: '2026-12-20', checkOut: '2026-12-22', totalAmount: 200, paidAmount: 200, holdExpiresAt: null, ...o,
})
const attn = (reservations: ResInput[], links: LinkInput[] = [], alerts: { id: string; propertyName: string | null; createdAt: string }[] = []) =>
  buildAttention({ now: NOW, today: TODAY, reservations, links, alerts })

describe('buildAttention', () => {
  it('returns empty when nothing needs attention', () => {
    expect(attn([res()])).toEqual([])
  })
  it('flags expired hold as problem', () => {
    const [i] = attn([res({ status: 'hold', holdExpiresAt: '2026-12-08T09:00:00Z', totalAmount: 100 })])
    expect(i.kind).toBe('hold_expired')
    expect(i.status).toBe('problem')
    expect(i.href).toBe('/properties/holds')
  })
  it('treats hold expiring exactly now as expired', () => {
    expect(attn([res({ status: 'hold', holdExpiresAt: NOW.toISOString() })])[0].kind).toBe('hold_expired')
  })
  it('flags hold expiring within 24h', () => {
    const [i] = attn([res({ status: 'hold', holdExpiresAt: '2026-12-09T09:59:00Z' })])
    expect(i.kind).toBe('hold_expiring')
    expect(i.status).toBe('hold')
  })
  it('ignores hold expiring in more than 24h', () => {
    expect(attn([res({ status: 'hold', holdExpiresAt: '2026-12-09T10:01:00Z' })])).toEqual([])
  })
  it('flags missing total', () => {
    const [i] = attn([res({ totalAmount: null })])
    expect(i.kind).toBe('missing_total')
  })
  it('ignores missing total for past stays', () => {
    expect(attn([res({ totalAmount: null, checkIn: '2026-12-01', checkOut: '2026-12-07' })])).toEqual([])
  })
  it('keeps stay ending today for missing total', () => {
    expect(attn([res({ totalAmount: null, checkIn: '2026-12-06', checkOut: TODAY })])).toHaveLength(1)
  })
  it('flags unpaid confirmed arriving within 7 days (boundaries)', () => {
    expect(attn([res({ checkIn: '2026-12-15', paidAmount: 50 })])[0].kind).toBe('unpaid_arriving')
    expect(attn([res({ checkIn: TODAY, paidAmount: null })])[0].kind).toBe('unpaid_arriving')
    expect(attn([res({ checkIn: '2026-12-16', paidAmount: 50 })])).toEqual([])
    expect(attn([res({ checkIn: '2026-12-07', checkOut: '2026-12-10', paidAmount: 50 })])).toEqual([])
  })
  it('does not flag fully paid or hold as unpaid arriving', () => {
    expect(attn([res({ checkIn: '2026-12-10', paidAmount: 200 })])).toEqual([])
    expect(attn([res({ status: 'hold', checkIn: '2026-12-10', holdExpiresAt: '2026-12-20T00:00:00Z', paidAmount: 0 })])).toEqual([])
  })
  it('flags sync failures, stale and never-synced links', () => {
    const fresh = '2026-12-08T08:00:00Z'
    const links: LinkInput[] = [
      { propertyName: 'A', channel: 'booking', lastOkAt: fresh, failCount: 0, lastError: null },
      { propertyName: 'B', channel: 'airbnb', lastOkAt: fresh, failCount: 2, lastError: 'timeout' },
      { propertyName: 'C', channel: 'booking', lastOkAt: '2026-12-08T03:59:00Z', failCount: 0, lastError: null },
      { propertyName: 'D', channel: 'airbnb', lastOkAt: null, failCount: 0, lastError: null },
      { propertyName: 'E', channel: 'booking', lastOkAt: '2026-12-08T04:00:00Z', failCount: 0, lastError: null },
    ]
    const items = attn([], links)
    expect(items.map(i => i.kind)).toEqual(['sync', 'sync', 'sync'])
    expect(items.every(i => i.href === '/properties/setup')).toBe(true)
  })
  it('includes alerts', () => {
    const [i] = attn([], [], [{ id: 'a1', propertyName: 'Студио 2', createdAt: '2026-12-08T01:00:00Z' }])
    expect(i.kind).toBe('alert')
    expect(i.status).toBe('problem')
  })
  it('sorts problems before warnings', () => {
    const items = attn([
      res({ id: 'a', totalAmount: null }),
      res({ id: 'b', status: 'hold', holdExpiresAt: '2026-12-08T09:00:00Z' }),
    ])
    expect(items[0].kind).toBe('hold_expired')
  })
})

describe('alertPropertyId', () => {
  it('parses conflict keys', () => {
    expect(alertPropertyId('conflict:abc-123:x')).toBe('abc-123')
    expect(alertPropertyId('other')).toBeNull()
  })
})

describe('buildTodayLists', () => {
  const stays = [
    { id: 's1', propertyId: 'p1', source: 'direct' as const, label: 'Мария', start: TODAY, end: '2026-12-10' },
    { id: 's2', propertyId: 'p2', source: 'booking' as const, label: 'booking', start: '2026-12-05', end: TODAY },
    { id: 's3', propertyId: 'p1', source: 'airbnb' as const, label: 'airbnb', start: '2026-12-09', end: '2026-12-11' },
  ]
  const jobs = [
    { date: TODAY, propertyId: 'p2', kind: 'turnover' as const, time: null, note: '', sameDayArrival: true },
    { date: TODAY, propertyId: 'p1', kind: 'extra' as const, time: '10:00', note: 'допълнително', sameDayArrival: false },
    { date: '2026-12-09', propertyId: 'p1', kind: 'turnover' as const, time: null, note: '', sameDayArrival: false },
  ]
  const names = { p1: 'Студио 1', p2: 'Студио 2' }
  it('splits arrivals, departures and cleaning for today only', () => {
    const l = buildTodayLists({ today: TODAY, stays, jobs, propertyNames: names })
    expect(l.arrivals.map(r => r.propertyName)).toEqual(['Студио 1'])
    expect(l.arrivals[0].who).toBe('Мария')
    expect(l.departures.map(r => r.who)).toEqual(['Booking'])
    expect(l.cleaning.map(r => r.propertyName)).toEqual(['Студио 1', 'Студио 2'])
    expect(l.cleaning[1].note).toContain('пристигане')
  })
  it('returns empty lists', () => {
    const l = buildTodayLists({ today: '2026-01-01', stays, jobs, propertyNames: names })
    expect(l).toEqual({ arrivals: [], departures: [], cleaning: [] })
  })
})

describe('deep links to the reservations list', () => {
  const link = (id: string) => `/properties/reservations?focus=${id}`
  it('builds the focus link', () => { expect(reservationHref('abc')).toBe(link('abc')) })
  it('expiring hold, missing total and unpaid link to the reservation', () => {
    expect(attn([res({ id: 'h1', status: 'hold', holdExpiresAt: '2026-12-09T09:59:00Z' })])[0].href).toBe(link('h1'))
    expect(attn([res({ id: 'm1', totalAmount: null })])[0].href).toBe(link('m1'))
    expect(attn([res({ id: 'u1', checkIn: '2026-12-10', paidAmount: 50 })])[0].href).toBe(link('u1'))
  })
  it('keeps the other links', () => {
    expect(attn([res({ status: 'hold', holdExpiresAt: '2026-12-08T09:00:00Z' })])[0].href).toBe('/properties/holds')
    expect(attn([], [], [{ id: 'a1', propertyName: null, createdAt: '2026-12-08T01:00:00Z' }])[0].href).toBe('/properties/calendar')
  })
})

describe('buildAttention: booking_pending', () => {
  const at = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString()
  it('flags a reservation created within the last 60 minutes as info', () => {
    const [i] = attn([res({ createdAt: at(10) })])
    expect(i.kind).toBe('booking_pending')
    expect(i.status).toBe('booking')
    expect(i.id).toBe('booking_pending:r1')
    expect(i.text).toContain('Чака Booking')
    expect(i.text).toContain('Студио 1')
    expect(i.href).toBe('/properties/reservations?focus=r1')
  })
  it('respects the 60 minute boundary', () => {
    expect(attn([res({ createdAt: at(59) })])).toHaveLength(1)
    expect(attn([res({ createdAt: at(60) })])).toEqual([])
    expect(attn([res({ createdAt: at(61) })])).toEqual([])
  })
  it('ignores missing, invalid and cancelled', () => {
    expect(attn([res({ createdAt: null })])).toEqual([])
    expect(attn([res({ createdAt: 'x' })])).toEqual([])
    expect(attn([res({ status: 'cancelled', createdAt: at(5) })])).toEqual([])
  })
  it('sorts after real problems', () => {
    const items = attn([res({ id: 'a', createdAt: at(5) }), res({ id: 'b', totalAmount: null })])
    expect(items.map(i => i.kind)).toEqual(['missing_total', 'booking_pending'])
  })
})
