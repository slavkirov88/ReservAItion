import { buildCsv, EXPENSE_CATEGORIES, EXPENSE_LABELS, REPORT_CATEGORIES, summarize } from './finance'

const props = [{ id: 'p1', name: 'Студио 1' }, { id: 'p2', name: 'Студио 2' }]
const base = { from: '2026-06-01', to: '2026-07-01', properties: props, reservations: [], blocks: [], expenses: [] }
const res = (o: Partial<Parameters<typeof summarize>[0]['reservations'][number]> = {}) => ({
  propertyId: 'p1', status: 'confirmed', checkIn: '2026-06-10', checkOut: '2026-06-13', totalAmount: 300, paidAmount: 100, ...o,
})
const blk = (o: Partial<Parameters<typeof summarize>[0]['blocks'][number]> = {}) => ({
  propertyId: 'p1', channel: 'booking', startDate: '2026-06-20', endDate: '2026-06-22', totalAmount: 200, paidAmount: 200, removed: false, ...o,
})
const p1 = (s: ReturnType<typeof summarize>) => s.properties.find(p => p.propertyId === 'p1')!

describe('constants', () => {
  it('has a Bulgarian label for every category', () => {
    expect(EXPENSE_CATEGORIES).toHaveLength(13)
    for (const c of REPORT_CATEGORIES) expect(EXPENSE_LABELS[c]).toBeTruthy()
    expect(EXPENSE_CATEGORIES as readonly string[]).not.toContain('booking_commission')
    expect(REPORT_CATEGORIES.slice(0, 9).map(c => EXPENSE_LABELS[c])).toEqual([
      'Паркинг', 'Такса нощувки', 'Реклама', 'Ток', 'Тур. данък', 'Почистване', 'Пране', 'Консумативи', 'Booking комисионна',
    ])
    expect(EXPENSE_LABELS.cleaning).toBe('Почистване')
  })
})

describe('summarize', () => {
  it('adds 18 % Booking commission as an expense, only for Booking stays starting in the period', () => {
    const s = summarize({
      ...base,
      properties: [{ id: 'p1', name: 'Студио 1', feePct: 40 }],
      blocks: [
        blk({ channel: 'booking', totalAmount: 1000 }),
        blk({ channel: 'airbnb', startDate: '2026-06-24', endDate: '2026-06-26', totalAmount: 500 }),
        blk({ channel: 'booking', startDate: '2026-05-28', endDate: '2026-06-02', totalAmount: 900 }),
        blk({ channel: 'booking', startDate: '2026-06-27', endDate: '2026-06-29', totalAmount: null }),
      ],
      expenses: [{ propertyId: 'p1', date: '2026-06-15', category: 'parking', amount: 50 }],
    })
    expect(p1(s).expensesByCategory.booking_commission).toBe(180)
    expect(p1(s).expensesByCategory.parking).toBe(50)
    expect(p1(s).expensesTotal).toBe(230)
    expect(p1(s).netRevenue).toBe(1270)
    expect(p1(s).managementFee).toBe(508)
    expect(p1(s).ownerPayout).toBe(762)
    expect(p1(s).bookingPct).toBe(18)
  })
  it('uses the property Booking commission when set', () => {
    const s = summarize({ ...base, properties: [{ id: 'p1', name: 'Студио 1', bookingPct: 15 }], blocks: [blk({ totalAmount: 1000 })] })
    expect(p1(s).expensesByCategory.booking_commission).toBe(150)
    expect(p1(s).bookingPct).toBe(15)
  })
  it('counts nights of a stay that started before the period, without its money', () => {
    const s = summarize({
      ...base,
      reservations: [res({ checkIn: '2026-05-28', checkOut: '2026-06-04', totalAmount: 700 })],
      blocks: [blk({ startDate: '2026-05-30', endDate: '2026-06-02', totalAmount: 300 })],
    })
    expect(p1(s).nights).toBe(3 + 1)
    expect(p1(s).revenue).toBe(0)
    expect(p1(s).unpriced).toBe(0)
  })
  it('ignores a stay that ends on the first day of the period', () => {
    const s = summarize({ ...base, reservations: [res({ checkIn: '2026-05-25', checkOut: '2026-06-01' })] })
    expect(p1(s).nights).toBe(0)
  })
  it('handles empty input', () => {
    const s = summarize({ ...base, properties: [] })
    expect(s.properties).toEqual([])
    expect(s.totals).toMatchObject({ nights: 0, revenue: 0, paid: 0, remaining: 0, unpriced: 0, expensesTotal: 0, profit: 0, expectedRevenue: 0, occupancyPct: 0 })
  })
  it('gives zeros for a property without data', () => {
    const s = summarize(base)
    expect(p1(s)).toMatchObject({ name: 'Студио 1', nights: 0, revenue: 0, profit: 0, occupancyPct: 0 })
    expect(Object.keys(p1(s).expensesByCategory)).toHaveLength(14)
  })
  it('counts revenue only from confirmed reservations and blocks', () => {
    const s = summarize({ ...base, reservations: [res()], blocks: [blk()] })
    expect(p1(s)).toMatchObject({ nights: 5, revenue: 500, paid: 300, remaining: 200, profit: 464 }) // 18 % от 200 за Booking
  })
  it('separates hold as expected revenue', () => {
    const s = summarize({ ...base, reservations: [res({ status: 'hold', totalAmount: 400 })] })
    expect(p1(s)).toMatchObject({ revenue: 0, nights: 0, profit: 0, expectedRevenue: 400 })
    expect(s.totals.expectedRevenue).toBe(400)
  })
  it('ignores cancelled, no_show and other statuses', () => {
    const s = summarize({ ...base, reservations: [res({ status: 'cancelled' }), res({ status: 'no_show' }), res({ status: 'inquiry' })] })
    expect(p1(s)).toMatchObject({ nights: 0, revenue: 0, expectedRevenue: 0 })
  })
  it('ignores removed blocks', () => {
    const s = summarize({ ...base, blocks: [blk({ removed: true })] })
    expect(p1(s).nights).toBe(0)
    expect(p1(s).revenue).toBe(0)
  })
  it('counts unpriced stays in nights but not revenue', () => {
    const s = summarize({ ...base, reservations: [res({ totalAmount: null, paidAmount: null })], blocks: [blk({ totalAmount: null, paidAmount: null })] })
    expect(p1(s)).toMatchObject({ nights: 5, revenue: 0, unpriced: 2, paid: 0, remaining: 0 })
  })
  it('attributes by check-in: from inclusive, to exclusive', () => {
    const s = summarize({
      ...base,
      reservations: [
        res({ checkIn: '2026-06-01', checkOut: '2026-06-02', totalAmount: 10 }),
        res({ checkIn: '2026-05-31', checkOut: '2026-06-03', totalAmount: 1000 }),
        res({ checkIn: '2026-07-01', checkOut: '2026-07-02', totalAmount: 2000 }),
        res({ checkIn: '2026-06-30', checkOut: '2026-07-01', totalAmount: 20 }),
      ],
    })
    expect(p1(s).revenue).toBe(30)
    // нощите са само вътре в юни: 1 (1 юни) + 2 (1-2 юни от престоя от 31 май) + 1 (30 юни)
    expect(p1(s).nights).toBe(4)
  })
  it('counts only nights inside the period for a stay crossing the period end', () => {
    const s = summarize({ ...base, reservations: [res({ checkIn: '2026-06-28', checkOut: '2026-07-05' })] })
    expect(p1(s).nights).toBe(3)
    expect(p1(s).revenue).toBe(300) // сумата остава в периода на настаняването
    expect(p1(s).occupancyPct).toBe(10) // 28, 29, 30 June = 3 of 30 days
  })
  it('rounds occupancy to one decimal and caps at 100', () => {
    const s = summarize({ ...base, reservations: [res({ checkIn: '2026-06-29', checkOut: '2026-07-05' })] })
    expect(p1(s).occupancyPct).toBe(6.7) // 2 of 30
    const full = summarize({ ...base, reservations: [res({ checkIn: '2026-06-01', checkOut: '2026-07-01' }), res({ checkIn: '2026-06-05', checkOut: '2026-06-10' })] })
    expect(p1(full).occupancyPct).toBe(100)
  })
  it('sums expenses by category and computes profit', () => {
    const s = summarize({
      ...base,
      reservations: [res({ totalAmount: 300 })],
      expenses: [
        { propertyId: 'p1', date: '2026-06-05', category: 'cleaning', amount: 40 },
        { propertyId: 'p1', date: '2026-06-06', category: 'cleaning', amount: 20.5 },
        { propertyId: 'p1', date: '2026-06-07', category: 'water', amount: 15 },
        { propertyId: 'p1', date: '2026-07-01', category: 'water', amount: 999 },
        { propertyId: 'p1', date: '2026-05-31', category: 'water', amount: 999 },
        { propertyId: 'zzz', date: '2026-06-07', category: 'water', amount: 999 },
      ],
    })
    expect(p1(s).expensesByCategory).toMatchObject({ cleaning: 60.5, water: 15, electricity: 0 })
    expect(p1(s).expensesTotal).toBe(75.5)
    expect(p1(s).profit).toBe(224.5)
    expect(s.totals.expensesByCategory.cleaning).toBe(60.5)
  })
  it('allows negative profit', () => {
    const s = summarize({ ...base, expenses: [{ propertyId: 'p1', date: '2026-06-05', category: 'repair', amount: 50 }] })
    expect(p1(s).profit).toBe(-50)
  })
  it('avoids float drift using cents', () => {
    const s = summarize({
      ...base,
      reservations: [res({ totalAmount: 0.1, paidAmount: 0.1 }), res({ totalAmount: 0.2, paidAmount: 0.2, checkIn: '2026-06-15', checkOut: '2026-06-16' })],
    })
    expect(p1(s).revenue).toBe(0.3)
    expect(p1(s).paid).toBe(0.3)
  })
  it('totals span all properties', () => {
    const s = summarize({ ...base, reservations: [res(), res({ propertyId: 'p2', totalAmount: 50, paidAmount: 50, checkOut: '2026-06-11' })] })
    expect(s.totals).toMatchObject({ nights: 4, revenue: 350, paid: 150, remaining: 200 })
    expect(s.totals.occupancyPct).toBeCloseTo(6.7, 5) // 4 nights / (30 days * 2 props)
  })
  it('accepts timestamps as dates', () => {
    const s = summarize({ ...base, reservations: [res({ checkIn: '2026-06-10T00:00:00+00:00', checkOut: '2026-06-12T00:00:00+00:00' })] })
    expect(p1(s).nights).toBe(2)
  })
})

describe('management fee and owner payout', () => {
  const withFee = (feePct: number | null | undefined, o: Partial<Parameters<typeof summarize>[0]> = {}) =>
    summarize({ ...base, properties: [{ id: 'p1', name: 'Студио 1', feePct }, { id: 'p2', name: 'Студио 2', feePct: 10 }], ...o })
  it('takes the fee on positive net', () => {
    const s = withFee(20, {
      reservations: [res({ totalAmount: 500 })],
      expenses: [{ propertyId: 'p1', date: '2026-06-05', category: 'cleaning', amount: 100 }],
    })
    expect(p1(s)).toMatchObject({ netRevenue: 400, feePct: 20, managementFee: 80, ownerPayout: 320, feeMissing: false })
  })
  it('gives fee 0 and negative payout on negative net', () => {
    const s = withFee(40, { expenses: [{ propertyId: 'p1', date: '2026-06-05', category: 'repair', amount: 50 }] })
    expect(p1(s)).toMatchObject({ netRevenue: -50, managementFee: 0, ownerPayout: -50 })
  })
  it('marks missing pct with fee 0', () => {
    const s = withFee(null, { reservations: [res({ totalAmount: 300 })] })
    expect(p1(s)).toMatchObject({ feePct: null, feeMissing: true, managementFee: 0, ownerPayout: 300 })
    const undef = withFee(undefined, { reservations: [res({ totalAmount: 300 })] })
    expect(p1(undef).feeMissing).toBe(true)
    expect(s.totals.feeMissingCount).toBe(1)
  })
  it('rounds 40% of 33.33 to cents', () => {
    const s = withFee(40, { reservations: [res({ totalAmount: 33.33 })] })
    expect(p1(s)).toMatchObject({ netRevenue: 33.33, managementFee: 13.33, ownerPayout: 20 })
  })
  it('totals are sums of rows', () => {
    const s = withFee(40, {
      reservations: [res({ totalAmount: 33.33 }), res({ propertyId: 'p2', totalAmount: 100.05, checkOut: '2026-06-11' })],
      expenses: [{ propertyId: 'p2', date: '2026-06-05', category: 'water', amount: 0.05 }],
    })
    const sum = (k: 'netRevenue' | 'managementFee' | 'ownerPayout') => Math.round(s.properties.reduce((a, p) => a + p[k] * 100, 0)) / 100
    expect(s.totals.netRevenue).toBe(sum('netRevenue'))
    expect(s.totals.managementFee).toBe(sum('managementFee'))
    expect(s.totals.ownerPayout).toBe(sum('ownerPayout'))
    expect(s.totals.managementFee).toBe(13.33 + 10)
    expect(s.totals.feeMissingCount).toBe(0)
  })
})

describe('buildCsv', () => {
  const s = summarize({
    ...base,
    reservations: [res({ totalAmount: 300.5 })],
    expenses: [{ propertyId: 'p1', date: '2026-06-05', category: 'cleaning', amount: 40 }],
  })
  it('starts with BOM, uses semicolons and Bulgarian headers', () => {
    const csv = buildCsv(s)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.split('\r\n')[0]).toBe('﻿Имот;Нощувки;Приход;Платено;Остава;Без цена;Разходи;Печалба;Заетост %;Чист приход;Процент;Твой дял;На собственика')
  })
  it('adds fee columns, with "няма процент" when missing and blank on totals', () => {
    const lines = buildCsv(s).split('\r\n')
    expect(lines).toContain('Студио 1;3;300,50;100,00;200,50;0;40,00;260,50;10,0;260,50;няма процент;0,00;260,50')
    const withPct = summarize({ ...base, properties: [{ id: 'p1', name: 'A', feePct: 40 }], reservations: [res({ totalAmount: 300 })] })
    const l2 = buildCsv(withPct).split('\r\n')
    expect(l2).toContain('A;3;300,00;100,00;200,00;0;0,00;300,00;10,0;300,00;40,00;120,00;180,00')
    expect(l2.some(l => l.startsWith('Общо;') && l.endsWith(';300,00;;120,00;180,00'))).toBe(true)
  })
  it('writes one row per property, totals and category section with comma decimals', () => {
    const lines = buildCsv(s).split('\r\n')
    expect(lines.some(l => l.startsWith('Студио 1;3;300,50;100,00;200,50;0;40,00;260,50;10,0'))).toBe(true)
    expect(lines.some(l => l.startsWith('Студио 2;0;'))).toBe(true)
    expect(lines.some(l => l.startsWith('Общо;3;300,50'))).toBe(true)
    expect(lines).toContain('Разходи по категория')
    expect(lines).toContain('Почистване;40,00')
  })
  it('prefixes formula-like text cells with a quote', () => {
    const evil = summarize({ ...base, properties: [{ id: 'p1', name: '=HYPERLINK("x")' }, { id: 'p2', name: '@a' }] })
    const csv = buildCsv(evil, [{ propertyName: '+1', date: '2026-06-05', category: 'other', amount: 5, note: '-2+3' }])
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'@a")
    expect(csv).toContain("'+1")
    expect(csv).toContain("'-2+3")
  })
  it('does not quote-prefix negative numbers', () => {
    const neg = summarize({ ...base, expenses: [{ propertyId: 'p1', date: '2026-06-05', category: 'repair', amount: 50 }] })
    expect(buildCsv(neg)).toContain(';-50,00;')
  })
  it('escapes separators and quotes in cells', () => {
    const csv = buildCsv(summarize({ ...base, properties: [{ id: 'p1', name: 'A;"B"' }] }))
    expect(csv).toContain('"A;""B"""')
  })
  it('adds detail rows when provided', () => {
    const csv = buildCsv(s, [{ propertyName: 'Студио 1', date: '2026-06-05', category: 'cleaning', amount: 40, note: 'бельо' }])
    expect(csv).toContain('Дата;Имот;Категория;Сума;Бележка')
    expect(csv).toContain('2026-06-05;Студио 1;Почистване;40,00;бельо')
  })
})
