import { summarize } from './finance'
import { buildStatement, ownerPeriods, periodText, pickPeriod, seasonSpan } from './owner-view'

describe('seasonSpan', () => {
  const seasons = [
    { startDate: '2027-06-01', endDate: '2027-06-30' },
    { startDate: '2027-07-01', endDate: '2027-08-31' },
    { startDate: '2027-09-01', endDate: '2027-09-20' },
    { startDate: '2026-06-01', endDate: '2026-07-02' },
  ]
  it('обхваща всички сезони, започващи през годината', () => {
    expect(seasonSpan(seasons, 2027)).toEqual({ from: '2027-06-01', to: '2027-09-21' })
  })
  it('без сезони е май-септември', () => {
    expect(seasonSpan(seasons, 2025)).toEqual({ from: '2025-05-01', to: '2025-10-01' })
  })
})

describe('ownerPeriods', () => {
  const ps = ownerPeriods('2026-12-10', [{ startDate: '2026-06-01', endDate: '2026-09-15' }])
  it('дава сезон, миналия сезон, година и месец', () => {
    expect(ps.map(p => [p.key, p.label, p.from, p.to])).toEqual([
      ['season', 'Сезон 2026', '2026-06-01', '2026-09-16'],
      ['last-season', 'Сезон 2025', '2025-05-01', '2025-10-01'],
      ['year', 'Година 2026', '2026-01-01', '2027-01-01'],
      ['month', 'Този месец', '2026-12-01', '2027-01-01'],
    ])
  })
  it('непознат ключ избира сезона', () => {
    expect(pickPeriod(ps, 'xx').key).toBe('season')
    expect(pickPeriod(ps, 'month').key).toBe('month')
    expect(pickPeriod(ps, undefined).key).toBe('season')
  })
  it('периодът се изписва с включителен край', () => {
    expect(periodText(ps[0])).toBe('01.06.2026 - 15.09.2026')
  })
})

describe('buildStatement', () => {
  const s = summarize({
    from: '2026-06-01', to: '2026-10-01',
    properties: [{ id: 'p1', name: 'Студио', feePct: 40 }],
    reservations: [{ propertyId: 'p1', status: 'confirmed', checkIn: '2026-07-01', checkOut: '2026-07-06', totalAmount: 500, paidAmount: 500 }],
    blocks: [{ propertyId: 'p1', channel: 'booking', startDate: '2026-08-01', endDate: '2026-08-06', totalAmount: 1000, paidAmount: 1000, removed: false }],
    expenses: [
      { propertyId: 'p1', date: '2026-07-10', category: 'parking', amount: 100 },
      { propertyId: 'p1', date: '2026-07-10', category: 'repair', amount: 20 },
    ],
  })
  const st = buildStatement(s.properties[0], 40, 18)
  it('показва редовете от таблицата в реда им, без празната такса нощувки', () => {
    expect(st.expenses.map(e => e.label)).toEqual([
      'Паркинг', 'Реклама', 'Ток', 'Тур. данък', 'Почистване', 'Пране', 'Консумативи', 'Booking комисионна (18 %)', 'Ремонт',
    ])
    expect(st.expenses.find(e => e.label === 'Паркинг')?.amount).toBe(100)
  })
  it('смята общо, чисто и дела 60/40', () => {
    expect(st).toMatchObject({ expensesTotal: 300, revenue: 1500, nights: 10, net: 1200, ownerPct: 60, managerPct: 40, owner: 720, manager: 480 })
  })
  it('такса нощувки се вижда, когато има сума', () => {
    const t = summarize({
      from: '2026-06-01', to: '2026-10-01', properties: [{ id: 'p1', name: 'Студио', feePct: 40 }], reservations: [], blocks: [],
      expenses: [{ propertyId: 'p1', date: '2026-07-10', category: 'nightly_fee', amount: 30 }],
    })
    expect(buildStatement(t.properties[0], 40).expenses[1]).toEqual({ label: 'Такса нощувки', amount: 30 })
  })
  it('без процент няма разделяне', () => {
    expect(buildStatement(s.properties[0], null)).toMatchObject({ ownerPct: null, managerPct: null })
  })
})
