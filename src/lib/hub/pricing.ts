import { fromMs, toMs } from './dates'

/** Промоция за дълъг престой: "4 за 3" (free_nights) или процент от нощувките (percent). */
export interface StayPromo {
  id: string
  kind: 'free_nights' | 'percent'
  minNights: number
  payNights: number | null
  percent: number | null
}

export interface PricingSeason {
  id: string
  name: string
  /** Промоциите, които важат за нощите в този сезон */
  promos?: StayPromo[]
  /** YYYY-MM-DD, включително */
  start: string
  /** YYYY-MM-DD, включително */
  end: string
}

export interface SeasonRate {
  nightlyRate: number | null
  weekendRate: number | null
}

export interface SuggestTotalInput {
  nightlyRate: number | null
  weekendRate: number | null
  cleaningFee: number | null
  checkIn: string
  checkOut: string
  seasons?: PricingSeason[]
  /** Цени на този имот по сезон (ключ: id на сезона) */
  seasonRates?: Record<string, SeasonRate>
  hasPet?: boolean
  petsAllowed?: boolean
  petFee?: number | null
  petFeeMode?: 'stay' | 'night'
  discount?: number | null
}

export interface SeasonBreakdownItem {
  seasonName: string | null
  nights: number
  rate: number
}

export interface SuggestedTotal {
  total: number
  nights: number
  weekendNights: number
  description: string
  petFee?: number
  discount?: number
  promo?: { label: string; amount: number }
  seasonBreakdown?: SeasonBreakdownItem[]
}

export interface PriceLine { label: string; amount: number }

export type SuggestTotalDetailed =
  | ({ ok: true; lines: PriceLine[] } & SuggestedTotal)
  | { ok: false; reason: 'invalid' | 'missing'; missingNights: number }

const DAY = 86_400_000
const toCents = (n: number | null | undefined): number => (n == null || !Number.isFinite(n) ? 0 : Math.round(n * 100))
const fmt = (c: number): string => (c / 100).toFixed(2).replace('.', ',')
const num = (n: number | null | undefined): n is number => n != null && Number.isFinite(n)

function validDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return fromMs(toMs(s)) === s
}

const nightsWord = (n: number): string => (n === 1 ? 'нощувка' : 'нощувки')
const weekendWord = (n: number): string => (n === 1 ? 'уикенд нощувка' : 'уикенд нощувки')

interface Group { weekend: boolean; rate: number; season: string | null; nights: number }

/** Най-изгодната промоция за нощите. Нощите над правилото се плащат по пълна цена; "подарък" са най-евтините нощи. */
function bestPromo(nights: { cents: number; promos: StayPromo[] }[]): { label: string; cents: number } | null {
  const byId = new Map<string, StayPromo>()
  for (const n of nights) for (const p of n.promos) byId.set(p.id, p)
  let best: { label: string; cents: number } | null = null
  for (const p of byId.values()) {
    const eligible = nights.filter(n => n.promos.some(x => x.id === p.id)).map(n => n.cents)
    if (eligible.length < p.minNights) continue
    let cents = 0
    let label = ''
    if (p.kind === 'free_nights' && p.payNights != null && p.payNights < p.minNights) {
      const free = p.minNights - p.payNights
      cents = [...eligible].sort((a, b) => a - b).slice(0, free).reduce((s, c) => s + c, 0)
      label = `Промоция ${p.minNights} за ${p.payNights}`
    } else if (p.kind === 'percent' && p.percent != null && p.percent > 0) {
      cents = Math.round(eligible.reduce((s, c) => s + c, 0) * p.percent / 100)
      label = `Промоция −${String(p.percent).replace('.', ',')} %`
    }
    if (cents > 0 && (!best || cents > best.cents)) best = { label: `${label}: −${fmt(cents)} €`, cents }
  }
  return best
}

/** Подробна цена за престой. checkOut е изключителен; краят на сезона е включителен. */
export function suggestTotalDetailed(input: SuggestTotalInput): SuggestTotalDetailed {
  const { checkIn, checkOut } = input
  if (!validDay(checkIn) || !validDay(checkOut) || checkOut <= checkIn) {
    return { ok: false, reason: 'invalid', missingNights: 0 }
  }

  const baseNightly = num(input.nightlyRate) ? toCents(input.nightlyRate) : null
  const baseWeekend = num(input.weekendRate) ? toCents(input.weekendRate) : null
  const seasons = input.seasons ?? []
  const seasonRates = input.seasonRates ?? {}

  const groups: Group[] = []
  let missing = 0
  let nights = 0
  let weekendNights = 0
  let nightsTotal = 0
  const priced: { cents: number; promos: StayPromo[] }[] = []

  const start = toMs(checkIn)
  const end = toMs(checkOut)
  for (let t = start; t < end; t += DAY) {
    const day = fromMs(t)
    const isWe = (() => { const d = new Date(t).getUTCDay(); return d === 5 || d === 6 })()
    const season = seasons.find(s => s.start <= day && day <= s.end) ?? null
    const sr = season ? seasonRates[season.id] : undefined

    let rate: number | null = null
    let weekend = false
    let seasonName: string | null = null
    if (sr) {
      const sNightly = num(sr.nightlyRate) ? toCents(sr.nightlyRate) : null
      const sWeekend = num(sr.weekendRate) ? toCents(sr.weekendRate) : null
      if (isWe && sWeekend != null) { rate = sWeekend; weekend = true } else if (sNightly != null) rate = sNightly
      if (rate != null) seasonName = season!.name
    }
    if (rate == null) {
      if (isWe && baseWeekend != null) { rate = baseWeekend; weekend = true } else if (baseNightly != null) rate = baseNightly
    }
    if (rate == null) { missing += 1; continue }

    nights += 1
    if (weekend) weekendNights += 1
    nightsTotal += rate
    priced.push({ cents: rate, promos: season?.promos ?? [] })
    const g = groups.find(x => x.weekend === weekend && x.rate === rate && x.season === seasonName)
    if (g) g.nights += 1
    else groups.push({ weekend, rate, season: seasonName, nights: 1 })
  }

  if (missing > 0) return { ok: false, reason: 'missing', missingNights: missing }

  const lines: PriceLine[] = groups.map(g => ({
    label: `${g.nights} ${g.weekend ? weekendWord(g.nights) : nightsWord(g.nights)} × ${fmt(g.rate)} €${g.season ? ` (${g.season})` : ''}`,
    amount: (g.nights * g.rate) / 100,
  }))

  const cleaning = toCents(input.cleaningFee)
  if (cleaning > 0) lines.push({ label: `почистване ${fmt(cleaning)} €`, amount: cleaning / 100 })

  let petCents = 0
  const fee = toCents(input.petFee)
  if (input.hasPet && input.petsAllowed && fee > 0) {
    petCents = input.petFeeMode === 'night' ? fee * nights : fee
    lines.push({ label: `куче ${fmt(petCents)} €`, amount: petCents / 100 })
  }

  const discount = toCents(input.discount)
  if (discount > 0) lines.push({ label: `намаление ${fmt(discount)} €`, amount: -discount / 100 })

  // Промоция: една, най-изгодната; не се комбинира с ръчно намаление.
  const promo = discount > 0 ? null : bestPromo(priced)
  if (promo) lines.push({ label: promo.label, amount: -promo.cents / 100 })

  const totalCents = Math.max(0, nightsTotal + cleaning + petCents - discount - (promo?.cents ?? 0))

  const description = lines
    .map((l, i) => (l.amount < 0 ? `− ${l.label}` : i === 0 ? l.label : `+ ${l.label}`))
    .join(' ')

  const breakdown: SeasonBreakdownItem[] = []
  for (const g of groups) {
    const b = breakdown.find(x => x.seasonName === g.season && x.rate === g.rate / 100)
    if (b) b.nights += g.nights
    else breakdown.push({ seasonName: g.season, nights: g.nights, rate: g.rate / 100 })
  }

  const result: SuggestedTotal = {
    total: totalCents / 100,
    nights,
    weekendNights,
    description,
    seasonBreakdown: breakdown,
  }
  if (petCents > 0) result.petFee = petCents / 100
  if (discount > 0) result.discount = discount / 100
  if (promo) result.promo = { label: promo.label, amount: promo.cents / 100 }
  return { ok: true, ...result, lines }
}

/** Предложена обща сума за престой; null при невалиден период или нощи без цена. */
export function suggestTotal(input: SuggestTotalInput): SuggestedTotal | null {
  const r = suggestTotalDetailed(input)
  if (!r.ok) return null
  const { ok: _ok, lines: _lines, ...rest } = r
  return rest
}
