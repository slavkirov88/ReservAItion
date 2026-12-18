import { z } from 'zod'
import { nightsBetween, todayInSofia } from './dates'
import { isUuid } from './ids'
import { moneyNullable } from './money'
import { MAX_STAY_NIGHTS, day } from './reservation-body'

export const MAX_GROUP_ITEMS = 5

const item = z.object({
  propertyId: z.string().refine(isUuid, 'Невалиден идентификатор'),
  adults: z.number().int().min(1).max(30),
  children: z.number().int().min(0).max(30).default(0),
  totalAmount: moneyNullable,
  discountAmount: moneyNullable,
  hasPet: z.boolean().default(false),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  /** Бележка за чистачката само за този апартамент. Празна = общата бележка на групата. */
  cleanerNote: z.string().max(500).default(''),
})

const schema = z.object({
  checkIn: day, checkOut: day,
  guestName: z.string().trim().min(1),
  guestPhone: z.string().trim().min(5),
  cleanerNote: z.string().default(''),
  /** Общото капаро за цялата група. */
  depositAmount: z.number().min(0).nullable().optional(),
  mode: z.enum(['hold', 'confirmed']).default('hold'),
  items: z.array(item).min(2).max(MAX_GROUP_ITEMS),
})

export type GroupBody = z.infer<typeof schema>
export type GroupItem = z.infer<typeof item>

/** Валидира POST /reservations/group: общи дати и гост, 2 до 5 различни апартамента. */
export function parseGroupBody(body: unknown, today: string = todayInSofia()): { ok: true; value: GroupBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const b = parsed.data
  if (b.checkOut <= b.checkIn) return { ok: false, error: 'Напускането трябва да е след пристигането' }
  if (nightsBetween(b.checkIn, b.checkOut) > MAX_STAY_NIGHTS) return { ok: false, error: `Престоят не може да е над ${MAX_STAY_NIGHTS} нощувки` }
  if (new Set(b.items.map(i => i.propertyId)).size !== b.items.length) return { ok: false, error: 'Един апартамент е избран два пъти' }
  if (b.mode === 'hold' && b.checkIn < today) return { ok: false, error: 'Задържане за минала дата не е позволено' }
  return { ok: true, value: b }
}
