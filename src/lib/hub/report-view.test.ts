import { categoryShares, kpiSummary, reportWarnings, periodPresets, clampPct, plural } from './report-view'
import type { FinanceGrandTotals } from './finance'
import { EXPENSE_CATEGORIES } from './finance'

const exp = (o: Record<string, number> = {}) =>
  Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c, o[c] ?? 0])) as FinanceGrandTotals['expensesByCategory']

const totals = (o: Partial<FinanceGrandTotals> = {}): FinanceGrandTotals => ({
  nights: 10, revenue: 1000, paid: 600, remaining: 400, unpriced: 0, expectedRevenue: 0,
  expensesByCategory: exp(), expensesTotal: 0, profit: 1000, occupancyPct: 50, netRevenue: 1000,
  managementFee: 200, ownerPayout: 800, feeMissingCount: 0, ...o,
})

describe('kpiSummary', () => {
  it('maps totals to five cards', () => {
    const k = kpiSummary(totals({ expensesTotal: 100, netRevenue: 900, managementFee: 180, ownerPayout: 720 }))
    expect(k.map(x => x.key)).toEqual(['revenue', 'expenses', 'net', 'fee', 'owner'])
    expect(k.map(x => x.value)).toEqual([1000, 100, 900, 180, 720])
    expect(k.every(x => x.label && x.caption)).toBe(true)
  })
})

describe('categoryShares', () => {
  it('skips zero categories, sorts desc, computes pct of total', () => {
    const r = categoryShares(exp({ cleaning: 75, repair: 25 }))
    expect(r.map(x => x.category)).toEqual(['cleaning', 'repair'])
    expect(r.map(x => x.pct)).toEqual([75, 25])
    expect(r[0].label).toBe('Почистване')
  })
  it('rounds to one decimal', () => {
    expect(categoryShares(exp({ water: 1, fees: 2 })).map(x => x.pct)).toEqual([66.7, 33.3])
  })
  it('empty when no expenses', () => {
    expect(categoryShares(exp())).toEqual([])
  })
})

describe('reportWarnings', () => {
  it('none for a clean summary', () => {
    expect(reportWarnings(totals())).toEqual([])
  })
  it('fee and unpriced warnings with links', () => {
    const w = reportWarnings(totals({ feeMissingCount: 2, unpriced: 3 }))
    expect(w).toHaveLength(2)
    expect(w[0]).toMatchObject({ kind: 'fee', href: '/properties/setup' })
    expect(w[0].text).toContain('2 имота')
    expect(w[1]).toMatchObject({ kind: 'unpriced', href: '/properties/reservations' })
    expect(w[1].text).toContain('3 резервации без цена')
  })
  it('singular forms', () => {
    const w = reportWarnings(totals({ feeMissingCount: 1, unpriced: 1 }))
    expect(w[0].text).toContain('1 имот ')
    expect(w[1].text).toContain('1 резервация без цена')
  })
})

describe('periodPresets / clampPct / plural', () => {
  it('presets', () => {
    expect(periodPresets(2026)).toEqual([
      { key: 'year', label: 'Тази година', from: '2026-01-01', to: '2026-12-31' },
      { key: 'summer', label: 'Лято май-септември', from: '2026-05-01', to: '2026-09-30' },
      { key: 'last', label: 'Миналата година', from: '2025-01-01', to: '2025-12-31' },
    ])
  })
  it('clampPct', () => {
    expect(clampPct(-5)).toBe(0)
    expect(clampPct(140)).toBe(100)
    expect(clampPct(NaN)).toBe(0)
    expect(clampPct(42.5)).toBe(42.5)
  })
  it('plural', () => {
    expect(plural(1, 'имот', 'имота')).toBe('1 имот')
    expect(plural(3, 'имот', 'имота')).toBe('3 имота')
  })
})
