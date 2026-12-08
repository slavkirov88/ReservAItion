import { suggestTotalDetailed, type PricingSeason } from './pricing'

export interface QuoteProperty {
  nightlyRate: number | null
  weekendRate: number | null
  cleaningFee: number | null
  petsAllowed?: boolean
  petFee?: number | null
  petFeeMode?: 'stay' | 'night'
  seasonRates?: { seasonId: string; nightlyRate: number; weekendRate: number | null }[]
}

/** Предложена обща сума за престой по цените на имота (за "Преизчисли сумата"). */
export function quoteForStay(
  p: QuoteProperty, seasons: PricingSeason[],
  s: { checkIn: string; checkOut: string; hasPet: boolean; discount: number | null },
): { total: number | null; missingNights?: number } {
  const seasonRates: Record<string, { nightlyRate: number | null; weekendRate: number | null }> = {}
  for (const r of p.seasonRates ?? []) seasonRates[r.seasonId] = { nightlyRate: r.nightlyRate, weekendRate: r.weekendRate }
  const q = suggestTotalDetailed({
    nightlyRate: p.nightlyRate, weekendRate: p.weekendRate, cleaningFee: p.cleaningFee,
    checkIn: s.checkIn, checkOut: s.checkOut, seasons, seasonRates,
    hasPet: s.hasPet && p.petsAllowed === true, petsAllowed: p.petsAllowed, petFee: p.petFee ?? null, petFeeMode: p.petFeeMode ?? 'stay',
    discount: s.discount,
  })
  if (q.ok) return { total: q.total }
  return q.reason === 'missing' ? { total: null, missingNights: q.missingNights } : { total: null }
}
