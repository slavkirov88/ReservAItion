import { z } from 'zod'
import { normalizePhone } from './phone'

const SPAM_WORDS = ['tourist-europa', 'tourist-group', 'tourist catalog', 'catalogue of travel']
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const body = z.object({
  name: z.string().trim().max(200).default(''),
  phone: z.string().trim().max(40).default(''),
  email: z.string().trim().max(200).default(''),
  place: z.string().trim().max(200).default(''),
  checkIn: isoDay.optional().nullable(),
  checkOut: isoDay.optional().nullable(),
  guests: z.coerce.number().int().min(1).max(100).optional().nullable(),
  message: z.string().max(8000).default(''),
  externalId: z.string().trim().max(200).optional().nullable(),
  receivedAt: z.string().trim().max(40).optional().nullable(),
})

/** Подписът на формата и излишните интервали излизат от съобщението. */
export function cleanMessage(raw: string): string {
  let m = raw.replace(/\r/g, '')
  m = m.split(/\n?-{3,}\s*\nThis email was sent from the booking form[\s\S]*/)[0]
  m = m.replace(/\n?Sent from Студиото До Морето[\s\S]*/, '').replace(/\n\*Email\*[\s\S]*/, '')
  m = m.replace(/\s*\n\s*/g, ' ').replace(/^[\s*\-\]]+|[\s*\-\]]+$/g, '')
  return m === '#ERROR!' ? '' : m.slice(0, 3900)
}

/** Имена от случайни букви са спам от формата. */
export function looksLikeSpam(name: string, message: string, email: string): boolean {
  if (/^[A-Za-z]{10,}$/.test(name) && (name.match(/[A-Z]/g)?.length ?? 0) >= 3) return true
  const t = `${message} ${email}`.toLowerCase()
  return SPAM_WORDS.some(w => t.includes(w))
}

export interface Inquiry {
  name: string; phone: string; email: string; place: string
  checkIn: string | null; checkOut: string | null; guests: number | null
  message: string; externalId: string | null; receivedAt: string | null
}

export function parseInquiry(raw: unknown): { ok: true; value: Inquiry } | { ok: false; error: string; spam?: boolean } {
  const r = body.safeParse(raw)
  if (!r.success) return { ok: false, error: 'Невалидно запитване' }
  const b = r.data
  const message = cleanMessage(b.message)
  const email = b.email.toLowerCase()
  const name = b.name === '*' ? '' : b.name
  if (!normalizePhone(b.phone) && !email) return { ok: false, error: 'Нужен е телефон или имейл' }
  if (looksLikeSpam(name, message, email)) return { ok: false, error: 'Спам', spam: true }
  // грешни дати (напускане преди настаняване, 1970) влизат без дати
  let checkIn = b.checkIn ?? null
  let checkOut = b.checkOut ?? null
  if (!checkIn || !checkOut || checkOut <= checkIn || checkIn < '2025-01-01') { checkIn = null; checkOut = null }
  return { ok: true, value: { name, phone: b.phone, email, place: b.place, checkIn, checkOut, guests: b.guests ?? null, message, externalId: b.externalId || null, receivedAt: b.receivedAt || null } }
}
