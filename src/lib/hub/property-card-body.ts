import { z } from 'zod'
import { moneyNullable } from './money'

const textOrNull = (max: number) =>
  z.string().trim().max(max).transform(s => (s === '' ? null : s)).nullable().optional()

const schema = z.object({
  ownerName: textOrNull(200),
  /** Собственикът от CRM-а (таблица owners). */
  ownerId: z.string().uuid().nullable().optional(),
  nightlyRate: moneyNullable,
  weekendRate: moneyNullable,
  cleaningFee: moneyNullable,
  minStay: z.number().int().min(1).max(365).nullable().optional(),
  managementFeePct: z
    .number()
    .finite()
    .min(0)
    .max(100)
    .refine(n => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, 'Най-много 2 знака след запетаята')
    .nullable()
    .optional(),
  bookingCommissionPct: z.number().finite().min(0).max(100)
    .refine(n => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, 'Най-много 2 знака след запетаята')
    .nullable().optional(),
  propertyNotes: textOrNull(5000),
  city: textOrNull(100),
  building: textOrNull(200),
  capacityGuests: z.number().int().min(1).max(100).nullable().optional(),
  petsAllowed: z.boolean().optional(),
  petFee: moneyNullable,
  petFeeMode: z.enum(['stay', 'night']).optional(),
  estiEnabled: z.boolean().optional(),
  estiFloor: textOrNull(10),
  estiRoom: textOrNull(10),
  estiUin: textOrNull(40),
  depositAccount: z.enum(['main', 'alt']).optional(),
  /** Код за плащане: номерът на апартамента в основанието на превода. */
  paymentCode: textOrNull(40),
  /** Група (комплекс, сграда): по нея се копира и се групират имотите. */
  groupLabel: textOrNull(100),
})

/** Само подадените полета. Липсващо = не се променя, null = изчиства. */
export type PropertyCardPatch = z.infer<typeof schema>

export function parsePropertyCardBody(body: unknown): { ok: true; value: PropertyCardPatch } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const value: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(parsed.data)) if (v !== undefined) value[k] = v
  if (Object.keys(value).length === 0) return { ok: false, error: 'Няма полета за промяна' }
  return { ok: true, value: value as PropertyCardPatch }
}

const COLUMNS: Record<keyof PropertyCardPatch, string> = {
  ownerName: 'owner_name',
  ownerId: 'owner_id',
  nightlyRate: 'nightly_rate',
  weekendRate: 'weekend_rate',
  cleaningFee: 'cleaning_fee',
  minStay: 'min_stay',
  managementFeePct: 'management_fee_pct',
  bookingCommissionPct: 'booking_commission_pct',
  propertyNotes: 'property_notes',
  city: 'city',
  building: 'building',
  capacityGuests: 'capacity_guests',
  petsAllowed: 'pets_allowed',
  petFee: 'pet_fee',
  petFeeMode: 'pet_fee_mode',
  estiEnabled: 'esti_enabled',
  estiFloor: 'esti_floor',
  estiRoom: 'esti_room',
  estiUin: 'esti_uin',
  depositAccount: 'deposit_account',
  paymentCode: 'payment_code',
  groupLabel: 'group_label',
}

export function toDbColumns(patch: PropertyCardPatch): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) out[COLUMNS[k as keyof PropertyCardPatch]] = v
  }
  return out
}

export const PROPERTY_CARD_SELECT = 'owner_name, owner_id, nightly_rate, weekend_rate, cleaning_fee, min_stay, management_fee_pct, booking_commission_pct, property_notes, city, building, capacity_guests, pets_allowed, pet_fee, pet_fee_mode, esti_enabled, esti_floor, esti_room, esti_uin, deposit_account, payment_code'

const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v))

/** DB ред -> camelCase поле за GET. */
export function cardFromRow(r: Record<string, unknown>) {
  return {
    ownerName: r.owner_name == null ? null : String(r.owner_name),
    ownerId: r.owner_id == null ? null : String(r.owner_id),
    nightlyRate: numOrNull(r.nightly_rate),
    weekendRate: numOrNull(r.weekend_rate),
    cleaningFee: numOrNull(r.cleaning_fee),
    minStay: numOrNull(r.min_stay),
    managementFeePct: numOrNull(r.management_fee_pct),
    bookingCommissionPct: numOrNull(r.booking_commission_pct),
    propertyNotes: r.property_notes == null ? null : String(r.property_notes),
    city: r.city == null ? null : String(r.city),
    building: r.building == null ? null : String(r.building),
    capacityGuests: numOrNull(r.capacity_guests),
    petsAllowed: r.pets_allowed === true,
    petFee: numOrNull(r.pet_fee),
    petFeeMode: (r.pet_fee_mode === 'night' ? 'night' : 'stay') as 'stay' | 'night',
    estiEnabled: r.esti_enabled === true,
    estiFloor: r.esti_floor == null ? null : String(r.esti_floor),
    estiRoom: r.esti_room == null ? null : String(r.esti_room),
    estiUin: r.esti_uin == null ? null : String(r.esti_uin),
    depositAccount: (r.deposit_account === 'alt' ? 'alt' : 'main') as 'main' | 'alt',
    paymentCode: r.payment_code == null ? null : String(r.payment_code),
  }
}
