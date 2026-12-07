export type Channel = 'booking' | 'airbnb'
export type Source = 'direct' | 'hold' | 'booking' | 'airbnb' | 'manual'

/** end е изключителен (денят на напускане) */
export interface Interval { start: string; end: string }

export interface OccupancyItem extends Interval {
  source: Source
  refId: string
  label: string
}

export interface GuestPrep {
  adults: number | null
  children: number | null
  cot: boolean
  extraTowels: number
  extraSheets: number
  note: string
  /** false = брой гости непознат (външна резервация без добавени данни) */
  known: boolean
}

export const UNKNOWN_PREP: GuestPrep = {
  adults: null, children: null, cot: false, extraTowels: 0, extraSheets: 0, note: '', known: false,
}

export function prepFromInfo(info: Record<string, unknown> | null | undefined): GuestPrep {
  if (!info || typeof info.adults !== 'number') return { ...UNKNOWN_PREP, note: typeof info?.note === 'string' ? info.note : '' }
  return {
    adults: info.adults,
    children: typeof info.children === 'number' ? info.children : 0,
    cot: info.cot === true,
    extraTowels: typeof info.extraTowels === 'number' ? info.extraTowels : 0,
    extraSheets: typeof info.extraSheets === 'number' ? info.extraSheets : 0,
    note: typeof info.note === 'string' ? info.note : '',
    known: true,
  }
}
