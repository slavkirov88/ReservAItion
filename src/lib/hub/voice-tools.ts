/**
 * Гласовият рецепционист (Vapi) към хъба: превръща параметрите на инструментите
 * на Vapi във входа на общия рецепционист. Само чисти функции.
 */

type Params = Record<string, unknown>

const text = (v: unknown): string | undefined => {
  if (typeof v === 'number') return String(v)
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined
}
const count = (v: unknown): number | undefined => {
  const t = text(v)
  if (t == null) return undefined
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined
}
const yes = (v: unknown): boolean => v === true || (typeof v === 'string' && /^(true|да|yes|1)$/i.test(v.trim()))

/** Общ брой гости от възрастни + деца; undefined, ако не са казани. */
export function voiceGuests(p: Params): number | undefined {
  const adults = count(p.adults)
  const children = count(p.children)
  if (adults == null && children == null) return undefined
  const total = (adults ?? 0) + (children ?? 0)
  return total > 0 ? total : undefined
}

/** Вход за check_availability от get_available_room_types. */
export function voiceStayInput(p: Params): Record<string, unknown> {
  const guests = voiceGuests(p)
  const property = text(p.property) ?? text(p.room_type)
  return {
    check_in: text(p.check_in_date), check_out: text(p.check_out_date),
    ...(guests != null ? { guests } : {}),
    ...(property ? { property } : {}),
    ...(yes(p.pets) ? { pets: true } : {}),
  }
}

/** Вход за запитването от send_booking_inquiry; телефонът идва от обаждането, ако гостът не го каже. */
export function voiceInquiryInput(p: Params, callerPhone: string | null): Record<string, unknown> {
  const adults = count(p.adults)
  const children = count(p.children)
  const note = [
    adults != null ? `възрастни: ${adults}` : '',
    children ? `деца: ${children}${text(p.children_ages) ? ` (${text(p.children_ages)})` : ''}` : '',
    yes(p.pets) ? 'с домашен любимец' : '',
    text(p.note) ?? '',
  ].filter(Boolean).join('; ')
  const guests = voiceGuests(p)
  return {
    name: text(p.guest_name),
    phone: text(p.guest_phone) ?? callerPhone ?? undefined,
    ...(text(p.guest_email) ? { email: text(p.guest_email) } : {}),
    ...(text(p.property) ?? text(p.room_type) ? { property: text(p.property) ?? text(p.room_type) } : {}),
    ...(text(p.check_in_date) ? { check_in: text(p.check_in_date) } : {}),
    ...(text(p.check_out_date) ? { check_out: text(p.check_out_date) } : {}),
    ...(guests != null ? { guests } : {}),
    ...(note ? { note: note.slice(0, 500) } : {}),
  }
}

export const VOICE_INQUIRY_OK = 'Записах запитването! Ще се свържем с Вас скоро за потвърждение. Довиждане!'
export const VOICE_INQUIRY_FAIL = 'В момента не мога да изпратя запитването. Моля, обадете се пак след малко.'
export const VOICE_ERROR = 'В момента не мога да проверя. Мога да запиша име и телефон и ще Ви се обадим.'
