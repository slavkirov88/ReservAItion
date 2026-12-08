import { EXPENSE_CATEGORIES, EXPENSE_LABELS, type ExpenseCategory, type FinanceGrandTotals } from './finance'

/** Чисти помощници за екрана "Отчет". Без React и без достъп до база. */

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

export function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, n))
}

export interface Kpi { key: 'revenue' | 'expenses' | 'net' | 'fee' | 'owner'; label: string; caption: string; value: number }

export function kpiSummary(t: Pick<FinanceGrandTotals, 'revenue' | 'expensesTotal' | 'netRevenue' | 'managementFee' | 'ownerPayout'>): Kpi[] {
  return [
    { key: 'revenue', label: 'Приход', caption: 'от нощувки за периода', value: t.revenue },
    { key: 'expenses', label: 'Разходи', caption: 'всички категории', value: t.expensesTotal },
    { key: 'net', label: 'Чист приход', caption: 'приход минус разходи', value: t.netRevenue },
    { key: 'fee', label: 'Твой дял', caption: 'такса за управление', value: t.managementFee },
    { key: 'owner', label: 'На собственика', caption: 'чист приход минус твоя дял', value: t.ownerPayout },
  ]
}

export interface CategoryShare { category: ExpenseCategory; label: string; amount: number; pct: number }

/** Категориите с разход, подредени низходящо; pct е дял от общия разход с 1 знак. */
export function categoryShares(byCat: Record<ExpenseCategory, number>): CategoryShare[] {
  const total = EXPENSE_CATEGORIES.reduce((s, c) => s + (byCat[c] > 0 ? byCat[c] : 0), 0)
  if (total <= 0) return []
  return EXPENSE_CATEGORIES
    .filter(c => byCat[c] > 0)
    .map(c => ({ category: c, label: EXPENSE_LABELS[c], amount: byCat[c], pct: Math.round((byCat[c] / total) * 1000) / 10 }))
    .sort((a, b) => b.amount - a.amount)
}

export interface ReportWarning { kind: 'fee' | 'unpriced'; text: string; href: string; linkLabel: string }

export function reportWarnings(t: Pick<FinanceGrandTotals, 'feeMissingCount' | 'unpriced'>): ReportWarning[] {
  const out: ReportWarning[] = []
  if (t.feeMissingCount > 0) {
    out.push({ kind: 'fee', text: `За ${plural(t.feeMissingCount, 'имот', 'имота')} няма процент за управление, твоят дял не е изчислен.`, href: '/properties/setup', linkLabel: 'Задай процент' })
  }
  if (t.unpriced > 0) {
    out.push({ kind: 'unpriced', text: `${plural(t.unpriced, 'резервация', 'резервации')} без цена не влизат в прихода.`, href: '/properties/reservations', linkLabel: 'Попълни цените' })
  }
  return out
}

export interface PeriodPreset { key: 'year' | 'summer' | 'last'; label: string; from: string; to: string }

/** `to` е включително. */
export function periodPresets(year: number): PeriodPreset[] {
  return [
    { key: 'year', label: 'Тази година', from: `${year}-01-01`, to: `${year}-12-31` },
    { key: 'summer', label: 'Лято май-септември', from: `${year}-05-01`, to: `${year}-09-30` },
    { key: 'last', label: 'Миналата година', from: `${year - 1}-01-01`, to: `${year - 1}-12-31` },
  ]
}
