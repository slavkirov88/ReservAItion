import { z } from 'zod'
import { nightsBetween } from './dates'
import { isUuid } from './ids'
import { money } from './money'
import { MAX_STAY_NIGHTS, day } from './reservation-body'

const schema = z.object({
  checkIn: day.optional(),
  checkOut: day.optional(),
  propertyId: z.string().refine(isUuid, 'Невалиден идентификатор').optional(),
  totalAmount: money.optional(),
  guestName: z.string().trim().min(1).max(200).optional(),
  guestPhone: z.string().trim().min(5).max(50).optional(),
  adults: z.number().int().min(1).max(30).optional(),
  children: z.number().int().min(0).max(30).optional(),
  cot: z.boolean().optional(),
  hasPet: z.boolean().optional(),
  extraTowels: z.number().int().min(0).max(50).optional(),
  extraSheets: z.number().int().min(0).max(50).optional(),
  cleanerNote: z.string().max(2000).optional(),
  depositAmount: money.nullable().optional(),
  paidAmount: money.optional(),
  discountAmount: money.nullable().optional(),
  holdUntil: day.optional(),
}).strict()

export type ReservationUpdate = z.infer<typeof schema>

/** Тяло на PATCH /reservations/[id]: дати (и двете), имот, суми, гост и допълнения; поне едно поле. */
export function parseReservationUpdateBody(body: unknown): { ok: true; value: ReservationUpdate } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const b = parsed.data
  if ((b.checkIn == null) !== (b.checkOut == null)) return { ok: false, error: 'Подай и двете дати' }
  if (Object.values(b).every(v => v === undefined)) return { ok: false, error: 'Няма какво да се промени' }
  if (b.checkIn != null && b.checkOut != null) {
    if (b.checkOut <= b.checkIn) return { ok: false, error: 'Напускането трябва да е след пристигането' }
    if (nightsBetween(b.checkIn, b.checkOut) > MAX_STAY_NIGHTS) {
      return { ok: false, error: `Престоят не може да е над ${MAX_STAY_NIGHTS} нощувки` }
    }
  }
  return { ok: true, value: b }
}
