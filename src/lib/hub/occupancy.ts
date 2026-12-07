import type { ICalEvent } from '../ical'
import { addDays } from './dates'
import type { Channel, OccupancyItem } from './types'

export interface ReservationInput {
  id: string
  guest_name: string
  check_in_date: string
  check_out_date: string | null
  status: string
}
export interface ExternalBlockInput {
  id: string
  channel: Channel
  start_date: string
  end_date: string
  removed_at: string | null
}
export interface ManualBlockInput {
  id: string
  start_date: string
  end_date: string
  reason: string | null
}

export function buildOccupancy(input: {
  reservations: ReservationInput[]
  external: ExternalBlockInput[]
  manual: ManualBlockInput[]
}): OccupancyItem[] {
  const out: OccupancyItem[] = []

  for (const r of input.reservations) {
    if (r.status !== 'confirmed' && r.status !== 'hold') continue
    const start = r.check_in_date.slice(0, 10)
    let end = r.check_out_date ? r.check_out_date.slice(0, 10) : addDays(start, 1)
    if (end <= start) end = addDays(start, 1)
    out.push({ start, end, source: r.status === 'hold' ? 'hold' : 'direct', refId: r.id, label: r.guest_name })
  }
  for (const e of input.external) {
    if (e.removed_at) continue
    out.push({ start: e.start_date.slice(0, 10), end: e.end_date.slice(0, 10), source: e.channel, refId: e.id, label: e.channel === 'airbnb' ? 'Airbnb' : 'Booking' })
  }
  for (const m of input.manual) {
    out.push({ start: m.start_date.slice(0, 10), end: m.end_date.slice(0, 10), source: 'manual', refId: m.id, label: m.reason || 'Затворено' })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
}

/** Събития за износния линк на канала: всичко, освен собствените му елементи. */
export function feedEvents(channel: Channel, items: OccupancyItem[]): ICalEvent[] {
  return items
    .filter(i => i.source !== channel)
    .map(i => ({
      uid: `hub-${i.source}-${i.refId}@reservaition`,
      summary: 'Заето',
      dtstart: i.start,
      dtend: i.end,
      description: '',
      status: 'CONFIRMED',
    }))
}
