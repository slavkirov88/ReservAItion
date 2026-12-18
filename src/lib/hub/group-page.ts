import { nightsBetween } from './dates'

export interface GroupItemRow {
  propertyName: string
  checkIn: string
  checkOut: string
  status: string
  total: number | null
  paid: number | null
  holdExpiresAt: string | null
}

export type GroupState = 'hold' | 'confirmed' | 'closed'

export interface GroupView {
  state: GroupState
  items: { propertyName: string; checkIn: string; checkOut: string; nights: number; total: number | null }[]
  total: number | null
  paid: number
  /** Капарото, което още трябва да се плати (само докато задържането е живо). */
  depositDue: number | null
  /** Остава след платеното; null, ако няма обща сума. */
  remaining: number | null
  holdUntil: string | null
}

const round = (n: number) => Math.round(n * 100) / 100

/** Какво вижда клиентът на общия линк. Отказаните апартаменти не се показват. */
export function buildGroupView(rows: GroupItemRow[], deposit: number | null): GroupView {
  const active = rows.filter(r => r.status !== 'cancelled')
  if (active.length === 0) return { state: 'closed', items: [], total: null, paid: 0, depositDue: null, remaining: null, holdUntil: null }
  const total = active.every(r => r.total != null) ? round(active.reduce((a, r) => a + (r.total ?? 0), 0)) : null
  const paid = round(active.reduce((a, r) => a + (r.paid ?? 0), 0))
  const holds = active.filter(r => r.status === 'hold')
  const state: GroupState = holds.length > 0 ? 'hold' : 'confirmed'
  const expiries = holds.map(r => r.holdExpiresAt).filter((x): x is string => !!x).sort()
  const depositDue = state === 'hold' ? (deposit != null ? Math.max(0, round(deposit - paid)) : null) : null
  return {
    state,
    items: active.map(r => ({ propertyName: r.propertyName, checkIn: r.checkIn, checkOut: r.checkOut, nights: nightsBetween(r.checkIn, r.checkOut), total: r.total })),
    total, paid, depositDue,
    remaining: total != null ? Math.max(0, round(total - paid)) : null,
    holdUntil: expiries[0] ?? null,
  }
}
