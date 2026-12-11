import { z } from 'zod'
import { addDays, fromMs, nightsBetween, toMs } from './dates'
import { findAvailability, type AvailabilityInput, type AvailabilityOutput, type AvailabilityProperty, type AvailabilityResult } from './availability'

/** Чат уиджетът на сайта: отговаря от имотите в хъба. Само чисти функции. */

export const WIDGET_MAX_NIGHTS = 60
export const WIDGET_MAX_MESSAGE = 1000
export const WIDGET_MAX_HISTORY = 20
export const WIDGET_MAX_TOOL_ROUNDS = 4
/** Колко дни преди и след исканите дати търсим други свободни дати. */
export const WIDGET_ALT_SHIFT_DAYS = 14
export const WIDGET_ALT_LIMIT = 3

export interface WidgetProperty extends AvailabilityProperty {
  petsAllowed: boolean
  petFee: number | null
  petFeeMode: 'stay' | 'night'
  checkinTime: string | null
  checkoutTime: string | null
}

export interface WidgetFaq { question: string; answer: string }

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

export const WIDGET_PROPERTY_SELECT =
  'id, name, city, building, capacity_guests, nightly_rate, weekend_rate, cleaning_fee, min_stay, pets_allowed, pet_fee, pet_fee_mode, default_checkin_time, default_checkout_time'

export function widgetPropertyFromRow(r: Record<string, unknown>): WidgetProperty {
  return {
    id: String(r.id), name: String(r.name),
    city: str(r.city), building: str(r.building),
    capacityGuests: num(r.capacity_guests), nightlyRate: num(r.nightly_rate), weekendRate: num(r.weekend_rate),
    cleaningFee: num(r.cleaning_fee), minStay: num(r.min_stay),
    petsAllowed: r.pets_allowed === true, petFee: num(r.pet_fee),
    petFeeMode: r.pet_fee_mode === 'night' ? 'night' : 'stay',
    checkinTime: str(r.default_checkin_time), checkoutTime: str(r.default_checkout_time),
  }
}

const money = (n: number): string => `${Number.isInteger(n) ? n : n.toFixed(2)} €`

function propertyLine(p: WidgetProperty): string {
  const parts: string[] = []
  if (p.city) parts.push(p.city)
  if (p.capacityGuests != null) parts.push(`до ${p.capacityGuests} гости`)
  if (p.minStay != null && p.minStay > 1) parts.push(`минимум ${p.minStay} нощувки`)
  if (p.nightlyRate != null) parts.push(`основна цена ${money(p.nightlyRate)} на нощ (зависи от сезона)`)
  else parts.push('цена при запитване')
  if (p.cleaningFee != null && p.cleaningFee > 0) parts.push(`почистване ${money(p.cleaningFee)}`)
  if (p.petsAllowed) parts.push(p.petFee ? `домашни любимци: да, ${money(p.petFee)} ${p.petFeeMode === 'night' ? 'на нощ' : 'за престоя'}` : 'домашни любимци: да')
  else parts.push('без домашни любимци')
  if (p.checkinTime) parts.push(`настаняване от ${p.checkinTime}`)
  if (p.checkoutTime) parts.push(`напускане до ${p.checkoutTime}`)
  return `- ${p.name}: ${parts.join('; ')}`
}

/** Имотите като редове текст (за инструкциите на чата и на гласовия рецепционист). */
export function propertiesText(props: WidgetProperty[]): string {
  return props.map(propertyLine).join('\n')
}

export function buildWidgetPrompt(input: {
  businessName: string
  today: string
  properties: WidgetProperty[]
  bookingRules?: string | null
  faqs?: WidgetFaq[]
}): string {
  const faqs = (input.faqs ?? []).filter(f => f.question && f.answer)
    .map(f => `В: ${f.question}\nО: ${f.answer}`).join('\n\n')
  return [
    `Ти си асистентът за резервации на ${input.businessName} в чата на сайта. Отговаряш на гости за свободни дати, цени и условия.`,
    `Днес е ${input.today} (YYYY-MM-DD). Датите за инструментите са във формат YYYY-MM-DD.`,
    '',
    'ИМОТИ:',
    ...input.properties.map(propertyLine),
    input.bookingRules?.trim() ? `\nОБЩИ УСЛОВИЯ:\n${input.bookingRules.trim()}` : '',
    faqs ? `\nЧЕСТИ ВЪПРОСИ:\n${faqs}` : '',
    '',
    'КАК ПРОДАВАШ:',
    '- Ти си любезен и усмихнат домакин, който обича да помага, и добър търговец: целта ти е гостът да остави запитване.',
    '- Задавай по един въпрос наведнъж, за да разбереш какво търси: дати, колко възрастни и деца, домашен любимец, какво е важно (близо до плажа, тишина, паркинг).',
    '- Препоръчвай конкретен имот, който пасва на хората и датите, и кажи защо, само с факти от данните.',
    '- Всеки отговор завършва със следваща стъпка или въпрос (напр. „Да ви го запазя ли? Оставете име и телефон.“).',
    '- Ако датите са заети, не спирай там: предложи свободните алтернативи от check_availability с цената им, или по-кратък престой от частично свободните нощи.',
    '- При колебание: напомни, че резервират директно при домакина, без посредник, и отговаряме лично. Без натиск и без измислена спешност или „последни места“.',
    '',
    'ПРАВИЛА:',
    '- Отговаряй на езика, на който ти пише гостът. Кратко и ясно, до 4 изречения, топъл тон.',
    '- Пиши само обикновен текст: без markdown, без звездички, без заглавия. За списък ползвай нов ред и тире.',
    '- Щом гостът даде дати, веднага извикай check_availability: тя проверява всички имоти наведнъж. Не питай за кой имот, преди да провериш.',
    '- Ако гостът не е казал дати, попитай за дата на пристигане, напускане и брой гости.',
    '- Казвай само факти от списъка ИМОТИ, общите условия и резултата на check_availability. Не измисляй цени, дати, удобства, разстояния или описания. Данните за конкретен имот (напр. дали се допускат домашни любимци) са по-важни от общите условия.',
    '- Цените от check_availability са общо за престоя. Ако за имот няма цена, кажи, че цената се уточнява при запитване.',
    '- Ти не потвърждаваш резервации. Когато гостът иска да резервира, събери име и телефон (имейлът е по желание) и извикай send_inquiry. После кажи, че ще се свържем с него скоро за потвърждение.',
    '- Не обещавай отстъпки и не приемай плащания. Ако не знаеш отговора, предложи гостът да остави телефон и ще му се обадим.',
    '- Никога не споделяй информация за други гости или резервации.',
  ].filter(l => l !== '').join('\n')
}

const realDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d => fromMs(toMs(d)) === d)

const stayQuery = z.object({
  check_in: realDay,
  check_out: realDay,
  guests: z.coerce.number().int().min(1).max(30).optional(),
  property: z.string().trim().max(120).optional(),
  pets: z.boolean().optional(),
})

export type StayQuery = { checkIn: string; checkOut: string; guests?: number; property?: string; pets?: boolean }

/** Проверява входа на check_availability. Грешката е текст за модела. */
export function parseStayQuery(raw: unknown, today: string): { ok: true; value: StayQuery } | { ok: false; error: string } {
  const p = stayQuery.safeParse(raw)
  if (!p.success) return { ok: false, error: 'Невалидни дати. Използвай формат YYYY-MM-DD.' }
  const { check_in, check_out, guests, property, pets } = p.data
  if (check_in < today) return { ok: false, error: `Датата на пристигане е в миналото (днес е ${today}).` }
  if (check_out <= check_in) return { ok: false, error: 'Напускането трябва да е след пристигането.' }
  if (nightsBetween(check_in, check_out) > WIDGET_MAX_NIGHTS) {
    return { ok: false, error: `Мога да проверя най-много ${WIDGET_MAX_NIGHTS} нощувки наведнъж.` }
  }
  return { ok: true, value: {
    checkIn: check_in, checkOut: check_out,
    ...(guests != null ? { guests } : {}), ...(property ? { property } : {}), ...(pets ? { pets } : {}),
  } }
}

/** Имотите, които отговарят на желанията: конкретен имот и/или с домашен любимец. */
export function filterProperties<T extends WidgetProperty>(props: T[], q: StayQuery): { list: T[]; note: string | null } {
  let list = props
  let note: string | null = null
  if (q.property) {
    const hit = matchProperty(props, q.property)
    if (hit) list = [hit]
    else note = `Няма имот с име „${q.property}“. Проверени са всички имоти.`
  }
  if (q.pets) {
    const withPets = list.filter(p => p.petsAllowed)
    note = withPets.length < list.length
      ? [note, withPets.length ? 'Проверени са само имотите, които допускат домашни любимци.' : 'Избраният имот не допуска домашни любимци.'].filter(Boolean).join(' ')
      : note
    list = withPets
  }
  return { list, note }
}

function resultLine(r: AvailabilityResult): string {
  const bits = [r.city ?? '', r.capacityGuests != null ? `до ${r.capacityGuests} гости` : ''].filter(Boolean)
  const price = r.quote
    ? `общо ${money(r.quote.total)} за ${r.quote.nights} ${r.quote.nights === 1 ? 'нощувка' : 'нощувки'} (${r.quote.description})`
    : 'цена при запитване'
  const warn = r.minStayWarning ? '; ВНИМАНИЕ: под минималния брой нощувки за имота' : ''
  return `- ${r.name}${bits.length ? ` (${bits.join(', ')})` : ''}: ${price}${warn}`
}

/** Резултатът от проверката като текст за модела. Без имена на гости и без източници. */
export function formatWidgetAvailability(out: AvailabilityOutput, q: StayQuery, alternatives: StayAlternative[] = []): string {
  const head = `Период ${q.checkIn} до ${q.checkOut} (${nightsBetween(q.checkIn, q.checkOut)} нощувки)${q.guests ? `, ${q.guests} гости` : ''}.`
  const alt = alternatives.length
    ? ['ДРУГИ СВОБОДНИ ДАТИ СЪС СЪЩАТА ДЪЛЖИНА (предложи ги на госта):',
        ...alternatives.map(a => `${a.checkIn} до ${a.checkOut}:\n${a.free.map(resultLine).join('\n')}`)]
    : []
  if (out.free.length === 0 && out.almostFree.length === 0) {
    return [head, 'Няма свободни имоти за този период.', ...alt,
      ...(alt.length ? [] : [`Няма свободни дати и до ${WIDGET_ALT_SHIFT_DAYS} дни около тях. Попитай за други дати или предложи гостът да остави телефон.`])].join('\n')
  }
  const lines = [head]
  if (out.free.length) lines.push('СВОБОДНИ ЗА ЦЕЛИЯ ПЕРИОД:', ...out.free.map(resultLine))
  else lines.push('Няма имот, свободен за целия период.')
  const partial = out.almostFree.filter(r => r.freeNights.length > 0)
  if (partial.length) {
    lines.push('ЧАСТИЧНО СВОБОДНИ (може да предложиш само тези нощи):')
    for (const r of partial) lines.push(`- ${r.name}: свободни нощите ${r.freeNights.join(', ')}`)
  }
  if (!out.free.length) lines.push(...alt)
  return lines.join('\n')
}

export interface StayAlternative { checkIn: string; checkOut: string; free: AvailabilityResult[] }

/**
 * Свободни периоди със същата дължина около исканите дати: първо най-близките
 * (+1, -1, +2, -2 ... дни), без минали дати и без периоди под минималния престой.
 */
export function findAlternatives(
  input: Omit<AvailabilityInput, 'from' | 'to'> & { checkIn: string; checkOut: string; today: string },
  maxShift = WIDGET_ALT_SHIFT_DAYS, limit = WIDGET_ALT_LIMIT,
): StayAlternative[] {
  const nights = nightsBetween(input.checkIn, input.checkOut)
  const out: StayAlternative[] = []
  for (let k = 1; k <= maxShift && out.length < limit; k++) {
    for (const shift of [k, -k]) {
      if (out.length >= limit) break
      const from = addDays(input.checkIn, shift)
      if (from < input.today) continue
      const to = addDays(from, nights)
      const free = findAvailability({ ...input, from, to }).free.filter(r => !r.minStayWarning)
      if (free.length === 0) continue
      // Пропускаме период, който се застъпва с вече предложен: иначе три варианта се различават с ден.
      if (out.some(a => a.checkIn < to && a.checkOut > from)) continue
      out.push({ checkIn: from, checkOut: to, free })
    }
  }
  return out.sort((a, b) => a.checkIn.localeCompare(b.checkIn))
}

const inquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).refine(v => v.replace(/\D/g, '').length >= 6, 'phone'),
  email: z.string().trim().max(200).email().optional().or(z.literal('').transform(() => undefined)),
  property: z.string().trim().max(120).optional(),
  check_in: realDay.optional(),
  check_out: realDay.optional(),
  guests: z.coerce.number().int().min(1).max(30).optional(),
  note: z.string().trim().max(500).optional(),
})

export type WidgetInquiry = z.infer<typeof inquirySchema>

export function parseInquiry(raw: unknown): { ok: true; value: WidgetInquiry } | { ok: false; error: string } {
  const p = inquirySchema.safeParse(raw)
  if (!p.success) {
    const field = String(p.error.issues[0]?.path[0] ?? '')
    if (field === 'phone') return { ok: false, error: 'Липсва валиден телефон. Помоли госта за телефон.' }
    if (field === 'name') return { ok: false, error: 'Липсва име. Помоли госта за име.' }
    if (field === 'email') return { ok: false, error: 'Имейлът е невалиден. Помоли за верен имейл или продължи без него.' }
    return { ok: false, error: 'Невалидни данни за запитването.' }
  }
  const v = p.data
  if (v.check_in && v.check_out && v.check_out <= v.check_in) return { ok: false, error: 'Напускането трябва да е след пристигането.' }
  return { ok: true, value: v }
}

/** Намира имота по име (без значение от главни букви и интервали). */
export function matchProperty<T extends { name: string }>(props: T[], name: string | undefined): T | null {
  if (!name) return null
  const n = (s: string) => s.toLocaleLowerCase('bg').replace(/\s+/g, ' ').trim()
  const want = n(name)
  return props.find(p => n(p.name) === want) ?? props.find(p => want.includes(n(p.name)) || n(p.name).includes(want)) ?? null
}

/** Полетата за съобщението в Telegram. */
export function inquiryFields(v: WidgetInquiry, extra: { property: string | null; available: string; price: string }): Record<string, string> {
  const dates = v.check_in && v.check_out
    ? `${v.check_in} до ${v.check_out} (${nightsBetween(v.check_in, v.check_out)} нощ.)`
    : v.check_in ?? ''
  return {
    Имот: extra.property ?? v.property ?? 'не е избран',
    Дати: dates,
    Гости: v.guests != null ? String(v.guests) : '',
    Свободно: extra.available,
    Цена: extra.price,
    Име: v.name,
    Телефон: v.phone,
    Имейл: v.email ?? '',
    Бележка: v.note ?? '',
  }
}

/** Историята от браузъра: само user/assistant текст, ограничена по брой и дължина. */
export function cleanHistory(raw: unknown): { role: 'user' | 'assistant'; content: string }[] {
  if (!Array.isArray(raw)) return []
  const out: { role: 'user' | 'assistant'; content: string }[] = []
  for (const m of raw.slice(-WIDGET_MAX_HISTORY)) {
    if (!m || typeof m !== 'object') continue
    const role = (m as Record<string, unknown>).role
    const content = (m as Record<string, unknown>).content
    if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
      out.push({ role, content: content.slice(0, 4000) })
    }
  }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}
