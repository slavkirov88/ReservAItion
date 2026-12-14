import { nightsBetween } from '@/lib/hub/dates'

export interface StayRow { status: string; check_in_date: string; check_out_date: string | null; paid_amount: number | string | null }
export interface GuestStats { stays: number; nights: number; paid: number; last: string | null }

const day = (s: string | null) => String(s ?? '').slice(0, 10)

/** Само потвърдените резервации са реални нощувки; задържаните и отказаните не се броят. */
export function summarizeStays(rows: StayRow[]): GuestStats {
  let stays = 0, nights = 0, paid = 0
  let last: string | null = null
  for (const r of rows) {
    if (r.status !== 'confirmed' || !r.check_out_date) continue
    stays++
    nights += Math.max(0, nightsBetween(day(r.check_in_date), day(r.check_out_date)))
    const p = Number(r.paid_amount)
    if (Number.isFinite(p)) paid += p
    const ci = day(r.check_in_date)
    if (!last || ci > last) last = ci
  }
  return { stays, nights, paid: Math.round(paid * 100) / 100, last }
}
