import type { SupabaseClient } from '@supabase/supabase-js'
import { isGuestToken } from './guest-token'
import { parseOverrides, type MidstayOverrides } from './midstay'

/** Престой зад линк за госта: директна резервация или резервация от Booking/Airbnb. */
export interface GuestStay {
  kind: 'reservation' | 'block'
  id: string
  tenantId: string
  propertyId: string
  status: string
  checkIn: string
  checkOut: string
  guestName: string
  total: number | null
  paid: number | null
  holdExpiresAt: string | null
  /** Поискано капаро (директна резервация); при Booking и Airbnb няма. */
  depositAmount: number | null
  /** Колко души има в резервацията, ако знаем. */
  expected: number | null
  estiSubmittedAt: string | null
  estiUnlockedAt: string | null
  /** отказани или преместени междинни почиствания */
  midstayOverrides: MidstayOverrides
  /** кога гостът е натиснал "Напуснахме стаята" */
  leftAt: string | null
}

const day = (v: unknown) => String(v).slice(0, 10)
const numOrNull = (v: unknown) => (v == null ? null : Number(v))
const strOrNull = (v: unknown) => (v == null ? null : String(v))
const positive = (n: number | null) => (n != null && Number.isFinite(n) && n > 0 ? n : null)

/** Търси токена първо в директните резервации, после в блоковете. Само с serviceDb. */
export async function loadGuestStay(db: SupabaseClient, token: string): Promise<GuestStay | null> {
  if (!isGuestToken(token)) return null
  const { data: r } = await db.from('reservations')
    .select('id, status, check_in_date, check_out_date, guest_name, total_amount, paid_amount, hold_expires_at, deposit_amount, property_id, tenant_id, guests_count, adults, children, esti_submitted_at, esti_unlocked_at, midstay_overrides, left_at')
    .eq('guest_token', token).maybeSingle()
  if (r) {
    if (!r.property_id) return null
    const checkIn = day(r.check_in_date)
    const split = r.adults == null ? null : Number(r.adults) + Number(r.children ?? 0)
    return {
      kind: 'reservation', id: String(r.id), tenantId: String(r.tenant_id), propertyId: String(r.property_id),
      status: String(r.status), checkIn, checkOut: r.check_out_date ? day(r.check_out_date) : checkIn,
      guestName: String(r.guest_name ?? ''), total: numOrNull(r.total_amount), paid: numOrNull(r.paid_amount),
      holdExpiresAt: strOrNull(r.hold_expires_at), depositAmount: positive(numOrNull(r.deposit_amount)),
      expected: positive(numOrNull(r.guests_count)) ?? positive(split),
      estiSubmittedAt: strOrNull(r.esti_submitted_at), estiUnlockedAt: strOrNull(r.esti_unlocked_at),
      midstayOverrides: parseOverrides(r.midstay_overrides), leftAt: strOrNull(r.left_at),
    }
  }
  const { data: b } = await db.from('external_blocks')
    .select('id, start_date, end_date, removed_at, guest_info, property_id, tenant_id, esti_submitted_at, esti_unlocked_at, midstay_overrides, left_at')
    .eq('guest_token', token).maybeSingle()
  if (!b) return null
  const info = (b.guest_info ?? {}) as Record<string, unknown>
  const adults = numOrNull(info.adults)
  return {
    kind: 'block', id: String(b.id), tenantId: String(b.tenant_id), propertyId: String(b.property_id),
    // Блоковете от Booking и Airbnb са платени там; премахнатият блок е отказан.
    status: b.removed_at ? 'cancelled' : 'confirmed',
    checkIn: day(b.start_date), checkOut: day(b.end_date),
    guestName: typeof info.name === 'string' ? info.name : '',
    // Суми не показваме: гостът плаща на Booking/Airbnb.
    total: null, paid: null, holdExpiresAt: null, depositAmount: null,
    expected: adults == null ? null : positive(adults + Number(numOrNull(info.children) ?? 0)),
    estiSubmittedAt: strOrNull(b.esti_submitted_at), estiUnlockedAt: strOrNull(b.esti_unlocked_at),
    midstayOverrides: parseOverrides(b.midstay_overrides), leftAt: strOrNull(b.left_at),
  }
}

/** Колоната за връзка в esti_guests. */
export const stayColumn = (kind: GuestStay['kind']) => (kind === 'reservation' ? 'reservation_id' : 'external_block_id')
export const stayTable = (kind: GuestStay['kind']) => (kind === 'reservation' ? 'reservations' : 'external_blocks')
