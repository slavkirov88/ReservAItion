import { addDays, nightsBetween } from './dates'

/** Разходи, които се въвеждат ръчно; редът е като в отчета за собственика. */
export const EXPENSE_CATEGORIES = [
  'parking', 'nightly_fee', 'advertising', 'electricity', 'tourist_tax', 'cleaning', 'laundry', 'supplies',
  'water', 'internet', 'repair', 'fees', 'other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

/** Комисионната на Booking се смята сама и не се въвежда ръчно; процентът е по имот, по подразбиране 18. */
export const BOOKING_COMMISSION_PCT = 18
export type ReportCategory = ExpenseCategory | 'booking_commission'
/** Всички редове с разходи в отчета, в реда на таблицата за собственика. */
export const REPORT_CATEGORIES: readonly ReportCategory[] = [
  'parking', 'nightly_fee', 'advertising', 'electricity', 'tourist_tax', 'cleaning', 'laundry', 'supplies', 'booking_commission',
  'water', 'internet', 'repair', 'fees', 'other',
]

export const EXPENSE_LABELS: Record<ReportCategory, string> = {
  parking: 'Паркинг',
  nightly_fee: 'Такса нощувки',
  advertising: 'Реклама',
  electricity: 'Ток',
  tourist_tax: 'Тур. данък',
  cleaning: 'Почистване',
  laundry: 'Пране',
  supplies: 'Консумативи',
  booking_commission: 'Booking комисионна',
  water: 'Вода',
  internet: 'Интернет',
  repair: 'Ремонт',
  fees: 'Такси',
  other: 'Друго',
}

export interface FinanceInput {
  from: string
  /** изключителна граница, YYYY-MM-DD */
  to: string
  properties: { id: string; name: string; feePct?: number | null; bookingPct?: number | null }[]
  reservations: { propertyId: string; status: string; checkIn: string; checkOut: string; totalAmount: number | null; paidAmount: number | null }[]
  blocks: { propertyId: string; channel: string; startDate: string; endDate: string; totalAmount: number | null; paidAmount: number | null; removed: boolean }[]
  expenses: { propertyId: string; date: string; category: ExpenseCategory | string; amount: number }[]
}

export interface PropertyFinance {
  propertyId: string
  name: string
  nights: number
  revenue: number
  paid: number
  /** сбор по престой на max(0, сума - платено) */
  remaining: number
  unpriced: number
  expectedRevenue: number
  expensesByCategory: Record<ReportCategory, number>
  expensesTotal: number
  profit: number
  occupancyPct: number
  /** приход минус разходи (може да е отрицателен) */
  netRevenue: number
  /** процент за управление; null = не е зададен */
  feePct: number | null
  /** процент комисионна на Booking за имота (с подразбирането) */
  bookingPct: number
  /** твоят дял: max(0, netRevenue) * feePct / 100 */
  managementFee: number
  /** netRevenue минус managementFee */
  ownerPayout: number
  feeMissing: boolean
}
type FinanceCore = Omit<PropertyFinance, 'propertyId' | 'name' | 'feePct' | 'bookingPct' | 'feeMissing'>
/** общата форма на ред (имот или общо) */
export type FinanceTotals = FinanceCore
export type FinanceGrandTotals = FinanceCore & { feeMissingCount: number }
export interface FinanceSummary {
  from: string
  to: string
  properties: PropertyFinance[]
  totals: FinanceGrandTotals
}

const cents = (n: number | null | undefined): number => (n == null || !Number.isFinite(n) ? 0 : Math.round(n * 100))
const money = (c: number): number => c / 100
const day = (s: string): string => s.slice(0, 10)

interface Acc {
  nights: number
  clipped: number
  revenue: number
  paid: number
  remaining: number
  unpriced: number
  expected: number
  exp: Record<ReportCategory, number>
  /** сума на таксите за управление в центове */
  fee: number
}
const emptyExp = (): Record<ReportCategory, number> =>
  Object.fromEntries(REPORT_CATEGORIES.map(c => [c, 0])) as Record<ReportCategory, number>
const emptyAcc = (): Acc => ({ nights: 0, clipped: 0, revenue: 0, paid: 0, remaining: 0, unpriced: 0, expected: 0, exp: emptyExp(), fee: 0 })

function finish(a: Acc, days: number, propCount: number): FinanceCore {
  const expensesByCategory = emptyExp()
  let expTotal = 0
  for (const c of REPORT_CATEGORIES) {
    expensesByCategory[c] = money(a.exp[c])
    expTotal += a.exp[c]
  }
  const cap = days * propCount
  const occ = cap > 0 ? Math.min(100, Math.round((a.clipped / cap) * 1000) / 10) : 0
  return {
    nights: a.nights,
    revenue: money(a.revenue),
    paid: money(a.paid),
    remaining: money(a.remaining),
    unpriced: a.unpriced,
    expectedRevenue: money(a.expected),
    expensesByCategory,
    expensesTotal: money(expTotal),
    profit: money(a.revenue - expTotal),
    occupancyPct: occ,
    netRevenue: money(a.revenue - expTotal),
    managementFee: money(a.fee),
    ownerPayout: money(a.revenue - expTotal - a.fee),
  }
}

export function summarize(input: FinanceInput): FinanceSummary {
  const { from, to } = input
  const days = Math.max(0, nightsBetween(from, to))
  const accs = new Map<string, Acc>(input.properties.map(p => [p.id, emptyAcc()]))
  const bookingPct = new Map(input.properties.map(p => [p.id, p.bookingPct ?? BOOKING_COMMISSION_PCT]))

  /** Нощите вътре в периода (за всеки престой, който го застъпва). */
  const addNights = (a: Acc, checkIn: string, checkOut: string) => {
    const realEnd = checkIn >= checkOut ? addDays(checkIn, 1) : checkOut
    const s = checkIn > from ? checkIn : from
    const e = realEnd < to ? realEnd : to
    const n = Math.max(0, nightsBetween(s, e))
    a.nights += n
    a.clipped += n
  }
  /** Сумите се водят към периода, в който е денят на настаняване. */
  const addMoney = (a: Acc, total: number | null, paid: number | null) => {
    if (total == null) {
      a.unpriced += 1
    } else {
      const t = cents(total)
      const p = cents(paid)
      a.revenue += t
      a.paid += p
      a.remaining += Math.max(0, t - p)
    }
  }

  for (const r of input.reservations) {
    const a = accs.get(r.propertyId)
    if (!a) continue
    const ci = day(r.checkIn)
    const startsIn = ci >= from && ci < to
    if (r.status === 'confirmed') {
      addNights(a, ci, day(r.checkOut))
      if (startsIn) addMoney(a, r.totalAmount, r.paidAmount)
    } else if (r.status === 'hold' && startsIn) a.expected += cents(r.totalAmount)
  }
  for (const b of input.blocks) {
    if (b.removed) continue
    const a = accs.get(b.propertyId)
    if (!a) continue
    const ci = day(b.startDate)
    addNights(a, ci, day(b.endDate))
    if (ci >= from && ci < to) {
      addMoney(a, b.totalAmount, b.paidAmount)
      if (b.channel === 'booking' && b.totalAmount != null) a.exp.booking_commission += Math.round((cents(b.totalAmount) * (bookingPct.get(b.propertyId) ?? BOOKING_COMMISSION_PCT)) / 100)
    }
  }
  for (const x of input.expenses) {
    const a = accs.get(x.propertyId)
    const d = day(x.date)
    if (!a || d < from || d >= to) continue
    if (!(EXPENSE_CATEGORIES as readonly string[]).includes(x.category)) continue
    a.exp[x.category as ExpenseCategory] += cents(x.amount)
  }

  const total = emptyAcc()
  let feeMissingCount = 0
  const properties: PropertyFinance[] = input.properties.map(p => {
    const a = accs.get(p.id)!
    const feePct = p.feePct ?? null
    const net = a.revenue - Object.values(a.exp).reduce((s, v) => s + v, 0)
    a.fee = feePct == null ? 0 : Math.round((Math.max(0, net) * feePct) / 100)
    if (feePct == null) feeMissingCount += 1
    total.fee += a.fee
    total.nights += a.nights
    total.clipped += a.clipped
    total.revenue += a.revenue
    total.paid += a.paid
    total.remaining += a.remaining
    total.unpriced += a.unpriced
    total.expected += a.expected
    for (const c of REPORT_CATEGORIES) total.exp[c] += a.exp[c]
    return { propertyId: p.id, name: p.name, ...finish(a, days, 1), feePct, bookingPct: bookingPct.get(p.id) ?? BOOKING_COMMISSION_PCT, feeMissing: feePct == null }
  })
  return { from, to, properties, totals: { ...finish(total, days, input.properties.length), feeMissingCount } }
}

export interface ExpenseDetailRow {
  propertyName: string
  date: string
  category: ExpenseCategory | string
  amount: number
  note: string
}

const num = (n: number, decimals = 2): string => n.toFixed(decimals).replace('.', ',')

/** Текстова клетка: защита от формули и екраниране на ; " и нови редове. */
function text(v: string): string {
  let s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  if (/[;"\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
  return s
}

export function buildCsv(summary: FinanceSummary, details?: ExpenseDetailRow[]): string {
  const rows: string[] = []
  rows.push(['Имот', 'Нощувки', 'Приход', 'Платено', 'Остава', 'Без цена', 'Разходи', 'Печалба', 'Заетост %', 'Чист приход', 'Процент', 'Твой дял', 'На собственика'].join(';'))
  const line = (name: string, f: FinanceCore, pct: string) =>
    [text(name), String(f.nights), num(f.revenue), num(f.paid), num(f.remaining), String(f.unpriced), num(f.expensesTotal), num(f.profit), num(f.occupancyPct, 1), num(f.netRevenue), pct, num(f.managementFee), num(f.ownerPayout)].join(';')
  for (const p of summary.properties) rows.push(line(p.name, p, p.feePct == null ? 'няма процент' : num(p.feePct)))
  rows.push(line('Общо', summary.totals, ''))
  rows.push('')
  rows.push('Разходи по категория')
  for (const c of REPORT_CATEGORIES) rows.push(`${text(EXPENSE_LABELS[c])};${num(summary.totals.expensesByCategory[c])}`)
  if (details && details.length) {
    rows.push('')
    rows.push('Дата;Имот;Категория;Сума;Бележка')
    for (const d of details) {
      const label = (EXPENSE_LABELS as Record<string, string>)[d.category] ?? String(d.category)
      rows.push([text(d.date), text(d.propertyName), text(label), num(d.amount), text(d.note)].join(';'))
    }
  }
  return '﻿' + rows.join('\r\n') + '\r\n'
}
