/** Чиста логика за страницата на собственика: периоди и редове на отчета като в таблицата за края на сезона. */
import { addDays } from './dates'
import { EXPENSE_LABELS, REPORT_CATEGORIES, type FinanceTotals, type ReportCategory } from './finance'

export type OwnerPeriodKey = 'season' | 'last-season' | 'year' | 'month'
export interface OwnerPeriod { key: OwnerPeriodKey; label: string; from: string; /** изключителна граница */ to: string }

/** Сезонът за година Y: от най-ранното начало до най-късния край на сезоните, започващи през Y; без сезони - май-септември. */
export function seasonSpan(seasons: { startDate: string; endDate: string }[], year: number): { from: string; to: string } {
  const own = seasons.filter(s => Number(s.startDate.slice(0, 4)) === year)
  if (own.length === 0) return { from: `${year}-05-01`, to: `${year}-10-01` }
  const from = own.reduce((m, s) => (s.startDate < m ? s.startDate : m), own[0].startDate)
  const end = own.reduce((m, s) => (s.endDate > m ? s.endDate : m), own[0].endDate)
  return { from, to: addDays(end, 1) }
}

export function ownerPeriods(today: string, seasons: { startDate: string; endDate: string }[]): OwnerPeriod[] {
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const monthFrom = `${y}-${String(m).padStart(2, '0')}-01`
  const monthTo = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return [
    { key: 'season', label: `Сезон ${y}`, ...seasonSpan(seasons, y) },
    { key: 'last-season', label: `Сезон ${y - 1}`, ...seasonSpan(seasons, y - 1) },
    { key: 'year', label: `Година ${y}`, from: `${y}-01-01`, to: `${y + 1}-01-01` },
    { key: 'month', label: 'Този месец', from: monthFrom, to: monthTo },
  ]
}

export function pickPeriod(periods: OwnerPeriod[], key: string | undefined): OwnerPeriod {
  return periods.find(p => p.key === key) ?? periods[0]
}

/** Разходите от таблицата на собственика се показват винаги (и с 0); останалите само ако има сума. */
const ALWAYS: ReportCategory[] = ['parking', 'nightly_fee', 'advertising', 'electricity', 'tourist_tax', 'cleaning', 'laundry', 'supplies', 'booking_commission']

export interface StatementLine { label: string; amount: number }
export interface Statement {
  expenses: StatementLine[]
  expensesTotal: number
  revenue: number
  nights: number
  net: number
  ownerPct: number | null
  managerPct: number | null
  owner: number
  manager: number
}

/**
 * Редове на отчета. „Такса нощувки“ е само за имотите, където я има, затова при 0 се скрива.
 * Процентът на собственика е 100 минус процента на управителя.
 */
export function buildStatement(f: FinanceTotals, feePct: number | null, bookingPct: number | null = null): Statement {
  const expenses = REPORT_CATEGORIES
    .filter(c => f.expensesByCategory[c] > 0 || (ALWAYS.includes(c) && c !== 'nightly_fee'))
    .map(c => ({
      label: c === 'booking_commission' && bookingPct != null ? `${EXPENSE_LABELS[c]} (${bookingPct} %)` : EXPENSE_LABELS[c],
      amount: f.expensesByCategory[c],
    }))
  return {
    expenses,
    expensesTotal: f.expensesTotal,
    revenue: f.revenue,
    nights: f.nights,
    net: f.netRevenue,
    ownerPct: feePct == null ? null : Math.round((100 - feePct) * 100) / 100,
    managerPct: feePct,
    owner: f.ownerPayout,
    manager: f.managementFee,
  }
}

export const fmtDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
/** Текст на периода с включителен край. */
export const periodText = (p: { from: string; to: string }) => `${fmtDay(p.from)} - ${fmtDay(addDays(p.to, -1))}`
