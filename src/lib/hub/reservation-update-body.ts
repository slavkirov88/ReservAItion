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
}).strict()

export type ReservationUpdate = z.infer<typeof schema>

/** Тяло на PATCH /reservations/[id]: нови дати (и двете) и/или нов имот; сумата е по избор. */
export function parseReservationUpdateBody(body: unknown): { ok: true; value: ReservationUpdate } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const b = parsed.data
  if ((b.checkIn == null) !== (b.checkOut == null)) return { ok: false, error: 'Подай и двете дати' }
  if (b.checkIn == null && b.propertyId == null) return { ok: false, error: 'Няма какво да се промени: подай дати или имот' }
  if (b.checkIn != null && b.checkOut != null) {
    if (b.checkOut <= b.checkIn) return { ok: false, error: 'Напускането трябва да е след пристигането' }
    if (nightsBetween(b.checkIn, b.checkOut) > MAX_STAY_NIGHTS) {
      return { ok: false, error: `Престоят не може да е над ${MAX_STAY_NIGHTS} нощувки` }
    }
  }
  return { ok: true, value: b }
}
