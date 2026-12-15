/** Годишна картина по месеци за собственик: приход, разходи, чисто, негова част и дял на управителя. */
import { summarize, type FinanceInput, type FinanceSummary, type PropertyFinance } from './finance'

export interface MonthRow {
  /** YYYY-MM */
  month: string
  nights: number
  revenue: number
  expenses: number
  net: number
  owner: number
  manager: number
}

export interface YearPicture {
  year: number
  months: MonthRow[]
  total: MonthRow
  properties: PropertyFinance[]
  feeMissingCount: number
}

const pad = (n: number) => String(n).padStart(2, '0')

function row(month: string, s: FinanceSummary): MonthRow {
  const t = s.totals
  return { month, nights: t.nights, revenue: t.revenue, expenses: t.expensesTotal, net: t.netRevenue, owner: t.ownerPayout, manager: t.managementFee }
}

/** input е заредено за цялата година [Y-01-01, (Y+1)-01-01); месеците се смятат от същите данни. */
export function buildYearPicture(input: FinanceInput, year: number): YearPicture {
  const months: MonthRow[] = []
  for (let m = 1; m <= 12; m++) {
    const from = `${year}-${pad(m)}-01`
    const to = m === 12 ? `${year + 1}-01-01` : `${year}-${pad(m + 1)}-01`
    months.push(row(`${year}-${pad(m)}`, summarize({ ...input, from, to })))
  }
  const whole = summarize({ ...input, from: `${year}-01-01`, to: `${year + 1}-01-01` })
  return { year, months, total: row(String(year), whole), properties: whole.properties, feeMissingCount: whole.totals.feeMissingCount }
}
