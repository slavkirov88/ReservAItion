import { z } from 'zod'
import { addDays, nightsBetween } from './dates'
import { isUuid } from './ids'

export const LIST_LIMIT = 200

const schema = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(['all', 'hold', 'confirmed', 'cancelled']).default('all'),
  propertyId: z.string().refine(isUuid).optional(),
  period: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
  order: z.enum(['asc', 'desc']).optional(),
}).strict()

export interface ListQuery {
  q: string
  status: 'all' | 'hold' | 'confirmed' | 'cancelled'
  propertyId: string | null
  period: 'upcoming' | 'past' | 'all'
  order: 'asc' | 'desc'
}

/** Строга проверка на заявката; празните стойности се пропускат, непознатите параметри се отхвърлят. */
export function parseListQuery(sp: URLSearchParams): { ok: true; value: ListQuery } | { ok: false; error: string } {
  const raw: Record<string, string> = {}
  for (const [k, v] of sp.entries()) if (v !== '') raw[k] = v
  const p = schema.safeParse(raw)
  if (!p.success) return { ok: false, error: 'Невалидни параметри' }
  const d = p.data
  return { ok: true, value: { q: d.q, status: d.status, propertyId: d.propertyId ?? null, period: d.period, order: d.order ?? (d.period === 'past' ? 'desc' : 'asc') } }
}

/** Оставя само букви, цифри, интервал, + . - : символите на PostgREST филтрите (запетая, скоби, %, _, *, кавички) не минават. */
export function sanitizeSearch(s: string): string {
  return s.replace(/[^\p{L}\p{N}\s+.\-]/gu, '').trim()
}

export interface ListRow {
  id: string
  guestName: string
  guestPhone: string
  guestId: string | null
  propertyId: string
  propertyName: string
  city: string | null
  checkIn: string
  checkOut: string
  nights: number
  status: string
  total: number | null
  paid: number
  /** null, ако няма обща сума */
  remaining: number | null
  holdExpiresAt: string | null
  hasPet: boolean
  discount: number | null
  depositAmount: number | null
  adults: number
  children: number
  cot: boolean
  extraTowels: number
  extraSheets: number
  cleanerNote: string
  groupId: string | null
  /** Общото капаро на групата (само за резервации от група). */
  groupDeposit: number | null
}

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export const LIST_SELECT = 'id, guest_name, guest_phone, guest_id, property_id, status, check_in_date, check_out_date, total_amount, paid_amount, hold_expires_at, has_pet, discount_amount, deposit_amount, adults, children, cot, extra_towels, extra_sheets, cleaner_note, group_id, properties(name, city)'

export function toListRow(r: Record<string, unknown>): ListRow {
  const joined = Array.isArray(r.properties) ? r.properties[0] : r.properties
  const prop = (joined ?? {}) as { name?: unknown; city?: unknown }
  const checkIn = String(r.check_in_date).slice(0, 10)
  let checkOut = r.check_out_date ? String(r.check_out_date).slice(0, 10) : addDays(checkIn, 1)
  if (checkOut <= checkIn) checkOut = addDays(checkIn, 1)
  const total = num(r.total_amount)
  const paid = num(r.paid_amount) ?? 0
  return {
    id: String(r.id), guestName: String(r.guest_name ?? ''), guestPhone: String(r.guest_phone ?? ''), guestId: r.guest_id ? String(r.guest_id) : null,
    propertyId: String(r.property_id), propertyName: prop.name ? String(prop.name) : 'Имот', city: prop.city ? String(prop.city) : null,
    checkIn, checkOut, nights: nightsBetween(checkIn, checkOut), status: String(r.status),
    total, paid, remaining: total == null ? null : Math.max(0, Math.round((total - paid) * 100) / 100),
    holdExpiresAt: r.hold_expires_at ? String(r.hold_expires_at) : null,
    hasPet: r.has_pet === true, discount: num(r.discount_amount),
    depositAmount: num(r.deposit_amount), adults: num(r.adults) ?? 1, children: num(r.children) ?? 0, cot: r.cot === true,
    extraTowels: num(r.extra_towels) ?? 0, extraSheets: num(r.extra_sheets) ?? 0, groupId: r.group_id ? String(r.group_id) : null, groupDeposit: null, cleanerNote: r.cleaner_note ? String(r.cleaner_note) : ''
  }
}
