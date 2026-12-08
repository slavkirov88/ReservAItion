import { z } from 'zod'
import { fromMs, nightsBetween, toMs, todayInSofia } from './dates'
import { isUuid } from './ids'
import { moneyNullable } from './money'

export const MAX_STAY_NIGHTS = 365

export function isRealDate(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = toMs(day)
  return Number.isFinite(ms) && fromMs(ms) === day
}

export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate, 'Невалидна дата')

const schema = z.object({
  propertyId: z.string().refine(isUuid, 'Невалиден идентификатор'),
  checkIn: day, checkOut: day,
  guestName: z.string().trim().min(1),
  guestPhone: z.string().trim().min(5),
  adults: z.number().int().min(1).max(30),
  children: z.number().int().min(0).max(30).default(0),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  cleanerNote: z.string().default(''),
  depositAmount: z.number().min(0).nullable().optional(),
  totalAmount: moneyNullable,
  paidAmount: moneyNullable,
  hasPet: z.boolean().default(false),
  discountAmount: moneyNullable,
  mode: z.enum(['hold', 'confirmed']).default('hold'),
})

export type ReservationBody = z.infer<typeof schema>

/** Валидира тялото на POST /reservations: формат, реални дати, напускане след пристигане, престой до 365 нощувки. */
export function parseReservationBody(body: unknown, today: string = todayInSofia()): { ok: true; value: ReservationBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const b = parsed.data
  if (b.checkOut <= b.checkIn) return { ok: false, error: 'Напускането трябва да е след пристигането' }
  if (nightsBetween(b.checkIn, b.checkOut) > MAX_STAY_NIGHTS) {
    return { ok: false, error: `Престоят не може да е над ${MAX_STAY_NIGHTS} нощувки` }
  }
  if (b.totalAmount != null && b.paidAmount != null && b.paidAmount > b.totalAmount) {
    return { ok: false, error: 'Платеното не може да е повече от общата сума' }
  }
  if (b.mode === 'hold' && b.checkIn < today) return { ok: false, error: 'Задържане за минала дата не е позволено' }
  return { ok: true, value: b }
}
