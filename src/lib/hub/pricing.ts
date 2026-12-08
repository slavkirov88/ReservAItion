import { fromMs, toMs } from './dates'

export interface SuggestTotalInput {
  nightlyRate: number | null
  weekendRate: number | null
  cleaningFee: number | null
  checkIn: string
  checkOut: string
}

export interface SuggestedTotal {
  total: number
  nights: number
  weekendNights: number
  description: string
}

const DAY = 86_400_000
const toCents = (n: number | null | undefined): number => (n == null || !Number.isFinite(n) ? 0 : Math.round(n * 100))
const fmt = (c: number): string => (c / 100).toFixed(2).replace('.', ',')

function validDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return fromMs(toMs(s)) === s
}

const nightsWord = (n: number): string => (n === 1 ? 'нощувка' : 'нощувки')
const weekendWord = (n: number): string => (n === 1 ? 'уикенд нощувка' : 'уикенд нощувки')

/** Предложена обща сума за престой по цените от картата на имота. checkOut е изключителен. */
export function suggestTotal(input: SuggestTotalInput): SuggestedTotal | null {
  const { nightlyRate, weekendRate, cleaningFee, checkIn, checkOut } = input
  if (nightlyRate == null || !Number.isFinite(nightlyRate)) return null
  if (!validDay(checkIn) || !validDay(checkOut) || checkOut <= checkIn) return null

  const nightly = toCents(nightlyRate)
  const weekend = weekendRate == null || !Number.isFinite(weekendRate) ? null : toCents(weekendRate)
  const cleaning = toCents(cleaningFee)

  const start = toMs(checkIn)
  const end = toMs(checkOut)
  let weekdayNights = 0
  let weekendNights = 0
  for (let t = start; t < end; t += DAY) {
    const dow = new Date(t).getUTCDay() // 5 = петък, 6 = събота
    if (weekend != null && (dow === 5 || dow === 6)) weekendNights += 1
    else weekdayNights += 1
  }

  const totalCents = weekdayNights * nightly + weekendNights * (weekend ?? 0) + cleaning
  const parts: string[] = []
  if (weekdayNights > 0) parts.push(`${weekdayNights} ${nightsWord(weekdayNights)} × ${fmt(nightly)} €`)
  if (weekendNights > 0 && weekend != null) parts.push(`${weekendNights} ${weekendWord(weekendNights)} × ${fmt(weekend)} €`)
  if (cleaning > 0) parts.push(`почистване ${fmt(cleaning)} €`)

  return {
    total: totalCents / 100,
    nights: weekdayNights + weekendNights,
    weekendNights,
    description: parts.join(' + '),
  }
}
